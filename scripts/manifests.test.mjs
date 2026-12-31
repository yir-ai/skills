import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MCP_URL = "https://gateway.yir.ai/mcp";
const PRIVACY_URL = "https://yir.ai/privacy";
const TERMS_URL = "https://yir.ai/terms";
const SUPPORT_URL = "https://yir.ai/contact";

function readJson(relPath) {
  const raw = fs.readFileSync(path.join(ROOT, relPath), "utf8");
  return JSON.parse(raw);
}

test("all multi-client plugin manifests share one version and point to the hosted Yir MCP endpoint", () => {
  const claudeMarketplace = readJson(".claude-plugin/marketplace.json");
  const claudePlugin = readJson(".claude-plugin/plugin.json");
  const claudeMcp = readJson(".mcp.json");
  const orcaPlugin = readJson("orca-plugin.json");
  const cursorPlugin = readJson(".cursor-plugin/plugin.json");
  const cursorMcp = readJson("mcp.json");
  const codexPlugin = readJson(".codex-plugin/plugin.json");
  const codexMarketplace = readJson(".agents/plugins/marketplace.json");
  const geminiExt = readJson("gemini-extension.json");
  const agyPlugin = readJson(".antigravity-plugin/plugin.json");
  const agyMcp = readJson("mcp_config.json");

  const expectedVersion = claudeMarketplace.plugins[0].version;
  assert.match(expectedVersion, /^\d+\.\d+\.\d+$/);

  for (const [label, version] of [
    [".claude-plugin/plugin.json", claudePlugin.version],
    ["orca-plugin.json", orcaPlugin.version],
    [".cursor-plugin/plugin.json", cursorPlugin.version],
    [".codex-plugin/plugin.json", codexPlugin.version],
    ["gemini-extension.json", geminiExt.version],
    [".antigravity-plugin/plugin.json", agyPlugin.version],
  ]) {
    assert.equal(version, expectedVersion, `${label} version must stay in sync with .claude-plugin/marketplace.json`);
  }

  // Claude Code & Codex shared .mcp.json
  assert.equal(claudeMcp.mcpServers.yir.type, "http");
  assert.equal(claudeMcp.mcpServers.yir.url, MCP_URL);
  assert.equal(claudePlugin.privacyPolicyUrl, PRIVACY_URL);

  // Orca declarative manifest
  assert.equal(orcaPlugin.manifestVersion, 2);
  assert.equal(orcaPlugin.execution, "declarative");
  assert.equal(orcaPlugin.id, "yir");
  assert.equal(orcaPlugin.publisher, undefined, "Orca derives publisher from repo owner");
  assert.deepEqual(orcaPlugin.contributes.mcpServers, [{ name: "yir", url: MCP_URL }]);

  // Cursor manifest + mcp.json
  assert.equal(cursorPlugin.mcpServers, "./mcp.json");
  assert.equal(cursorMcp.mcpServers.yir.url, MCP_URL);

  // Codex manifest + marketplace directory rules
  assert.equal(codexPlugin.mcpServers, "./.mcp.json");
  assert.equal(codexPlugin.skills, "./skills/");
  const ui = codexPlugin.interface;
  assert.ok(ui.displayName.length > 0 && ui.displayName.length <= 30, "displayName must be <= 30 chars");
  assert.ok(ui.shortDescription.length > 0 && ui.shortDescription.length <= 30, "shortDescription must be <= 30 chars");
  assert.ok(ui.longDescription.length > 0 && ui.longDescription.length <= 4000, "longDescription must be <= 4000 chars");
  assert.doesNotMatch(
    `${ui.shortDescription} ${ui.longDescription}`,
    /\b(discount|free trial|promotion|savings|cheaper)\b/i,
    "listing copy must avoid promotional pricing claims"
  );
  assert.equal(ui.supportURL, SUPPORT_URL);
  assert.equal(ui.privacyPolicyURL, PRIVACY_URL);
  assert.equal(ui.termsOfServiceURL, TERMS_URL);
  assert.ok(Array.isArray(ui.capabilities) && ui.capabilities.length > 0);
  assert.ok(Array.isArray(ui.defaultPrompt) && ui.defaultPrompt.length <= 3);
  for (const prompt of ui.defaultPrompt) {
    assert.ok(prompt.length <= 128, "defaultPrompt entry must be <= 128 chars");
    assert.ok(!prompt.includes("@"), "defaultPrompt must omit @mentions");
  }
  assert.ok(fs.existsSync(path.join(ROOT, ui.composerIcon)));
  assert.ok(fs.existsSync(path.join(ROOT, ui.logo)));

  const codexEntry = codexMarketplace.plugins[0];
  assert.equal(codexEntry.name, "yir");
  assert.equal(codexEntry.source.path, "./");
  assert.equal(codexEntry.policy?.installation, "AVAILABLE");
  assert.equal(codexEntry.policy?.authentication, "ON_INSTALL");
  assert.ok(typeof codexEntry.category === "string" && codexEntry.category.length > 0);

  // Gemini CLI requires httpUrl (not legacy SSE url) for Streamable HTTP
  assert.equal(geminiExt.mcpServers.yir.httpUrl, MCP_URL);
  assert.equal(geminiExt.mcpServers.yir.url, undefined, "Gemini CLI uses httpUrl for Streamable HTTP, not url");
  assert.equal(geminiExt.mcpServers.yir.oauth?.enabled, true);

  // Antigravity manifest + mcp_config.json
  assert.equal(agyPlugin.name, "yir");
  assert.equal(agyMcp.mcpServers.yir.url, MCP_URL);
});

test("shared plugin icon exists and satisfies Orca/Cursor/Antigravity PNG rules", () => {
  const iconPath = path.join(ROOT, "assets/icon.png");
  const buf = fs.readFileSync(iconPath);
  assert.ok(buf.length <= 256 * 1024, "icon must be at most 256 KB");
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  assert.equal(width, height, "icon must be square");
  assert.ok(width >= 128, "icon must be at least 128x128");
});

test("README deeplinks decode cleanly to the hosted Yir MCP endpoint", () => {
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");

  const cursorMatch = readme.match(/cursor:\/\/anysphere\.cursor-deeplink\/mcp\/install\?name=yir&config=([A-Za-z0-9+/=_-]+)/);
  assert.ok(cursorMatch, "README must include Cursor one-click MCP install deeplink");
  const cursorCfg = JSON.parse(Buffer.from(cursorMatch[1], "base64").toString("utf8"));
  assert.deepEqual(cursorCfg, { url: MCP_URL });

  const vscodeMatch = readme.match(/vscode:mcp\/install\?([^\s)]+)/);
  assert.ok(vscodeMatch, "README must include VS Code one-click MCP install deeplink");
  const vscodeCfg = JSON.parse(decodeURIComponent(vscodeMatch[1]));
  assert.deepEqual(vscodeCfg, { name: "yir", type: "http", url: MCP_URL });
});
