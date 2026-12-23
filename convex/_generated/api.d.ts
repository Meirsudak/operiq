/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as workspaces from "../workspaces.js";
import type * as tasks from "../tasks.js";
import type * as projects from "../projects.js";
import type * as knowledge from "../knowledge.js";
import type * as assistant from "../assistant.js";
import type * as messaging from "../messaging.js";
import type * as integrations from "../integrations.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  workspaces: typeof workspaces;
  tasks: typeof tasks;
  projects: typeof projects;
  knowledge: typeof knowledge;
  messaging: typeof messaging;
  integrations: typeof integrations;
  assistant: typeof assistant;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
