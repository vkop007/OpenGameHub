import assert from "node:assert/strict";
import type { DiscoveredGame } from "../packages/game-discovery/src/index.ts";
import type { GameRegistryDocument } from "../packages/game-registry/src/index.ts";

/** Production verification must fail closed even though the builder isolates broken contributions. */
export function assertCompleteReleaseRegistry(
  registry: GameRegistryDocument,
  discovered: { games: Pick<DiscoveredGame, "id" | "version" | "entry" | "status">[]; duplicateIds: string[] }
): void {
  assert.ok(discovered.games.length > 0, "Expected at least one discovered game for a production release");
  assert.deepEqual(discovered.duplicateIds, [], "Duplicate contributed game IDs");
  assert.equal(registry.failedGames.length, 0,
    `Production registry has failed games: ${registry.failedGames.map((game) => `${game.id}: ${game.error}`).join("; ")}`);
  for (const game of discovered.games) {
    assert.equal(game.status, "supported", `Discovered game ${game.id} must be supported`);
  }
  const expectedById = new Map(discovered.games.map((game) => [game.id, game]));
  assert.equal(expectedById.size, discovered.games.length, "Duplicate discovered game IDs");
  assert.equal(new Set(registry.games.map((game) => game.id)).size, registry.games.length, "Duplicate published game IDs");
  const expected = discovered.games.map((game) => `${game.id}@${game.version}`).sort();
  const actual = registry.games.map((game) => `${game.id}@${game.version}`).sort();
  assert.deepEqual(actual, expected, "Production registry must publish every discovered game at its current version");
  for (const game of registry.games) {
    assert.equal(game.status, "published", `Game ${game.id} is not published`);
    assert.equal(game.playUrl, `/_games/${game.id}/${game.version}/${expectedById.get(game.id)!.entry}`, `Stale game entry URL for ${game.id}`);
  }
}
