
import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { getPreferences, type Preferences } from "./preferences";

const execFileAsync = promisify(execFile);

export interface PullRequest {
  number: number;
  title: string;
  url: string;
  createdAt: string;
  updatedAt: string;
  isDraft: boolean;
  repository: { nameWithOwner: string };
  author: { login: string } | null;

  additions: number;
  deletions: number;
  changedFiles: number;
}

export interface PullRequestDetails {
  body: string;
  headRefName: string;
  baseRefName: string;
  reviewDecision: string;
  labels: { name: string }[];
}

interface GraphQLResponse<T> {
  data?: T;
  errors?: { message: string }[];
}

async function graphql<T>(
  query: string,
  variables: Record<string, string | number> = {},
): Promise<T> {
  const args = ["api", "graphql", "-f", `query=${query}`];

  for (const [name, value] of Object.entries(variables)) {
    // -F performs type conversion, so numbers remain numbers.
    args.push("-F", `${name}=${value}`);
  }

  const { stdout } = await execFileAsync(getPreferences().ghPath, args, {
    maxBuffer: 10 * 1024 * 1024,
  });

  const response = JSON.parse(stdout) as GraphQLResponse<T>;

  if (response.errors?.length) {
    throw new Error(response.errors.map((error) => error.message).join("\n"));
  }

  if (!response.data) {
    throw new Error("GitHub returned no GraphQL data");
  }

  return response.data;
}

const REVIEW_QUEUE_QUERY = `
  query ReviewQueue($search: String!) {
    search(query: $search, type: ISSUE, first: 100) {
      nodes {
        ... on PullRequest {
          number
          title
          url
          createdAt
          updatedAt
          isDraft
          additions
          deletions
          changedFiles
          author {
            login
          }
          repository {
            nameWithOwner
          }
        }
      }
    }
  }
`;

interface ReviewQueueResponse {
  search: {
    nodes: (PullRequest | null)[];
  };
}

export function buildSearchQuery(preferences: Preferences): string {
  const qualifiers = [
    "is:pr",
    "is:open",
    preferences.directRequestsOnly
      ? "user-review-requested:@me"
      : "review-requested:@me",
    `sort:${preferences.sortOrder}`,
  ];

  if (!preferences.showDrafts) qualifiers.push("draft:false");
  if (preferences.extraQualifiers) qualifiers.push(preferences.extraQualifiers);

  return qualifiers.join(" ");
}

export async function fetchPullRequests(
  preferences: Preferences,
): Promise<PullRequest[]> {
  const data = await graphql<ReviewQueueResponse>(REVIEW_QUEUE_QUERY, {
    search: buildSearchQuery(preferences),
  });

  return data.search.nodes.filter(
    (pr): pr is PullRequest => pr !== null && "isDraft" in pr,
  );
}

const PULL_REQUEST_DETAILS_QUERY = `
  query PullRequestDetails($owner: String!, $repo: String!, $number: Int!) {
    repository(owner: $owner, name: $repo) {
      pullRequest(number: $number) {
        body
        headRefName
        baseRefName
        reviewDecision
        labels(first: 100) {
          nodes {
            name
          }
        }
      }
    }
  }
`;

interface PullRequestDetailsResponse {
  repository: {
    pullRequest: {
      body: string;
      headRefName: string;
      baseRefName: string;
      reviewDecision: string | null;
      labels: {
        nodes: { name: string }[];
      };
    } | null;
  } | null;
}

export async function fetchPullRequestDetails(
  pr: PullRequest,
): Promise<PullRequestDetails> {
  const [owner, repo] = pr.repository.nameWithOwner.split("/");

  const data = await graphql<PullRequestDetailsResponse>(
    PULL_REQUEST_DETAILS_QUERY,
    {
      owner,
      repo,
      number: pr.number,
    },
  );

  const details = data.repository?.pullRequest;

  if (!details) {
    throw new Error(`Pull request not found: ${pr.url}`);
  }

  return {
    body: details.body,
    headRefName: details.headRefName,
    baseRefName: details.baseRefName,
    reviewDecision: details.reviewDecision ?? "",
    labels: details.labels.nodes,
  };
}
