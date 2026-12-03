
import {
  Action,
  ActionPanel,
  Detail,
  Icon,
  List,
  openExtensionPreferences,
  showToast,
  Toast,
} from "@vicinae/api";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  fetchPullRequests,
  fetchPullRequestDetails,
  type PullRequest,
  type PullRequestDetails,
} from "./github";
import { getPreferences } from "./preferences";

function relativeDate(value: string): string {
  const seconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(value).getTime()) / 1000),
  );

  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

/**
 * Full-width detail screen for an individual pull request.
 * Data is fetched when this component is opened.
 */
function PullRequestDetail({ pr }: { pr: PullRequest }) {
  const [details, setDetails] = useState<PullRequestDetails | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    fetchPullRequestDetails(pr)
      .then((result) => {
        if (active) setDetails(result);
      })
      .catch((error) => {
        if (active) {
          void showToast({
            style: Toast.Style.Failure,
            title: "Failed to load PR details",
            message: String(error),
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pr.url]);

  const markdown = details
    ? `# ${pr.title}

**${pr.repository.nameWithOwner}** · #${pr.number}

---

${details.body || "*No description provided.*"}`
    : "Loading pull request details...";

  return (
    <Detail
      //isLoading={loading}
      markdown={markdown}
      metadata={
        <Detail.Metadata>
          <Detail.Metadata.Label
            title="Repository"
            text={pr.repository.nameWithOwner}
          />
          <Detail.Metadata.Label
            title="Author"
            text={pr.author?.login ?? "Unknown"}
          />
          <Detail.Metadata.Label
            title="Branch"
            text={
              details
                ? `${details.headRefName} → ${details.baseRefName}`
                : "Loading..."
            }
          />
          <Detail.Metadata.Label
            title="Review"
            text={details?.reviewDecision || "Not yet reviewed"}
          />
          <Detail.Metadata.Label
            title="Draft"
            text={pr.isDraft ? "Yes" : "No"}
          />
          <Detail.Metadata.Separator />
          <Detail.Metadata.Link
            title="GitHub"
            text={`PR #${pr.number}`}
            target={pr.url}
          />
					<Detail.Metadata.Separator />
					<Detail.Metadata.Label
						title="Additions"
						text={details ? `+${pr.additions}` : "Loading..."}
					/>
					<Detail.Metadata.Label
						title="Deletions"
						text={details ? `-${pr.deletions}` : "Loading..."}
					/>
					<Detail.Metadata.Label
						title="Changed Files"
						text={details ? String(pr.changedFiles) : "Loading..."}
					/>
        </Detail.Metadata>
      }
      actions={
        <ActionPanel>
          <Action.OpenInBrowser
            title="Open on GitHub"
            url={pr.url}
          />
          <Action.CopyToClipboard
            title="Copy PR URL"
            content={pr.url}
          />
        </ActionPanel>
      }
    />
  );
}

function PullRequestItem({
  pr,
  dateField,
  onRefresh,
}: {
  pr: PullRequest;
  dateField: "createdAt" | "updatedAt";
  onRefresh: () => void;
}) {
  return (
    <List.Item
      icon={pr.isDraft ? "pr_draft.svg" : "pr_open.svg"}
      title={pr.title}
      subtitle={`${pr.repository.nameWithOwner} · @${pr.author?.login ?? "unknown"}`}
      keywords={[
        pr.repository.nameWithOwner,
        pr.author?.login ?? "",
        String(pr.number),
      ]}
      accessories={[
        { tag: { value: `+${pr.additions}`, color: "#3fb950" } },
        { tag: { value: `−${pr.deletions}`, color: "#f85149" } },
        { text: `${pr.changedFiles} files` },
        { text: relativeDate(pr[dateField]) },
      ]}
      actions={
        <ActionPanel>
          <Action.Push
            title="View Pull Request Details"
            icon={Icon.Eye}
            target={<PullRequestDetail pr={pr} />}
          />
          <Action.OpenInBrowser
            title="Open on GitHub"
            url={pr.url}
          />
          <Action
            title="Refresh Review Requests"
            icon={Icon.ArrowClockwise}
            shortcut={{
              modifiers: ["ctrl"],
              key: "r",
            }}
            onAction={onRefresh}
          />
          <Action.CopyToClipboard
            title="Copy PR URL"
            shortcut={{
              modifiers: ["ctrl"],
              key: "c",
            }}
            content={pr.url}
          />
          <Action
            title="Open Extension Preferences"
            icon={Icon.Cog}
            shortcut={{
              modifiers: ["ctrl"],
              key: ",",
            }}
            onAction={() => void openExtensionPreferences()}
          />
        </ActionPanel>
      }
    />
  );
}

function pluralize(count: number): string {
  return `${count} pull request${count === 1 ? "" : "s"}`;
}

/**
 * Main searchable PR list.
 */
export default function ReviewQueue() {
  const preferences = useMemo(() => getPreferences(), []);
  const [prs, setPrs] = useState<PullRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);

    try {
      const results = await fetchPullRequests(preferences);
      setPrs(results);
    } catch (error) {
      await showToast({
        style: Toast.Style.Failure,
        title: "Failed to load review requests",
        message: String(error),
      });
    } finally {
      setLoading(false);
    }
  }, [preferences]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Map preserves insertion order, so repositories appear in the order of
  // their first PR under the chosen sort.
  const sections = useMemo(() => {
    if (!preferences.groupByRepository) {
      return [{ title: "Awaiting Your Review", prs }];
    }

    const byRepo = new Map<string, PullRequest[]>();
    for (const pr of prs) {
      const repo = pr.repository.nameWithOwner;
      byRepo.set(repo, [...(byRepo.get(repo) ?? []), pr]);
    }

    return [...byRepo].map(([title, repoPrs]) => ({ title, prs: repoPrs }));
  }, [prs, preferences.groupByRepository]);

  const onRefresh = () => void refresh();
  // Show the timestamp the list is sorted by.
  const dateField = preferences.sortOrder.startsWith("created")
    ? "createdAt"
    : "updatedAt";

  return (
    <List
      isLoading={loading}
      searchBarPlaceholder="Search pull requests..."
    >
      {sections.map((section) => (
        <List.Section
          key={section.title}
          title={section.title}
          subtitle={pluralize(section.prs.length)}
        >
          {section.prs.map((pr) => (
            <PullRequestItem
              key={pr.url}
              pr={pr}
              dateField={dateField}
              onRefresh={onRefresh}
            />
          ))}
        </List.Section>
      ))}
    </List>
  );
}
