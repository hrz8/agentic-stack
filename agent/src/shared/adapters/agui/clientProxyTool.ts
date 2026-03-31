import type { Tool as AgUiToolDefinition } from '@ag-ui/core';
import type { Agent } from '@strands-agents/sdk';

import { FunctionTool } from '@strands-agents/sdk';

const PROXY_MARKER = Symbol('agUiProxy');

/**
 * Creates a Strands FunctionTool that acts as a placeholder for an AG-UI
 * client-defined (frontend) tool. The tool returns a static string since
 * actual execution happens on the client side.
 */
export function createProxyTool(toolDef: AgUiToolDefinition): FunctionTool {
  const tool = new FunctionTool({
    name: toolDef.name,
    description: toolDef.description || '',
    inputSchema: toolDef.parameters ?? { type: 'object', properties: {} },
    callback: () => 'Forwarded to client',
  });

  // Mark as proxy for identification
  Object.defineProperty(tool, PROXY_MARKER, { value: true, enumerable: false });
  return tool;
}

/**
 * Checks whether a tool instance was created by `createProxyTool`.
 */
export function isProxyTool(tool: unknown): boolean {
  if (typeof tool !== 'object' || tool === null) {
    return false;
  }
  return Object.getOwnPropertySymbols(tool).includes(PROXY_MARKER)
    && (tool as Record<symbol, unknown>)[PROXY_MARKER] === true;
}

/**
 * Synchronises proxy tools in an Agent's tool registry with the AG-UI
 * client-defined tools list.
 *
 * - Removes stale proxy tools no longer in the client list
 * - Adds new proxy tools (skips if a native tool with the same name exists)
 * - Returns the updated set of tracked proxy tool names
 */
export function syncProxyTools(
  agent: Agent,
  agUiTools: AgUiToolDefinition[],
  trackedNames: Set<string>,
): Set<string> {
  const registry = agent.toolRegistry;
  const desiredNames = new Set(agUiTools.map(t => t.name).filter(Boolean));

  // Remove stale proxy tools
  for (const name of trackedNames) {
    if (!desiredNames.has(name)) {
      const existing = registry.get(name);
      if (existing && isProxyTool(existing)) {
        registry.remove(name);
      }
    }
  }

  // Add or update proxy tools
  const currentProxyNames = new Set<string>();
  for (const toolDef of agUiTools) {
    if (!toolDef.name) {
      continue;
    }

    const existing = registry.get(toolDef.name);

    // Skip if a native (non-proxy) tool exists with this name
    if (existing && !isProxyTool(existing)) {
      continue;
    }

    // Remove existing proxy before re-adding (registry.add throws on duplicates)
    if (existing) {
      registry.remove(toolDef.name);
    }

    const proxy = createProxyTool(toolDef);
    registry.add(proxy);
    currentProxyNames.add(toolDef.name);
  }

  return currentProxyNames;
}
