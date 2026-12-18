import { test, expect, _electron } from "@playwright/test";
import { promises as fs, existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const game = path.resolve(root, "../Lunaria");
const source = path.join(
  game,
  "HISTOIRE DE LUNARIA/Cinematiques studio/lunaria.game.json",
);
test.skip(
  !existsSync(source),
  "Requires the sibling game checkout with its private campaign",
);
test("Calibration uses the draft in Godot, preserves the target and applies one undoable change", async () => {
  test.setTimeout(540000);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lunaria-calibration-"));
  const file = path.join(dir, "copy.game.json");
  const original = await fs.readFile(source, "utf8");
  await fs.writeFile(file, original);
  await fs.writeFile(
    path.join(dir, "settings.json"),
    JSON.stringify({ libraryRoot: path.join(game, "LunariaArtLibrary") }),
  );
  await fs.writeFile(
    path.join(dir, "game-preview.json"),
    JSON.stringify({
      gameRoot: path.join(game, "game"),
      godotPath: process.env.GODOT_BIN,
    }),
  );
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      (x): x is [string, string] => typeof x[1] === "string",
    ),
  );
  delete env.LUNARIA_DEV_URL;
  const app = await _electron.launch({
    args: [root],
    env: { ...env, LUNARIA_E2E: "1", LUNARIA_TEST_USER_DATA: dir },
  });
  const page = await app.firstWindow();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.waitForURL("app://studio/index.html");
    await app.evaluate(({ dialog, BrowserWindow }, file) => {
      BrowserWindow.getAllWindows()[0].setSize(1590, 1050);
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [file],
      });
      dialog.showMessageBox = async () => ({
        response: 1,
        checkboxChecked: false,
      });
    }, file);
    await page
      .locator(".studio-sections")
      .getByRole("button", { name: "Campagne", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Actions du fichier projet" })
      .click();
    await page
      .getByRole("button", { name: "Ouvrir un projet…", exact: true })
      .click();
    await expect(page.locator(".gd-message")).toContainText("Projet ouvert.", {
      timeout: 25000,
    });
    await page
      .locator(".studio-sections")
      .getByRole("button", { name: /^Niveaux/ })
      .click();
    await page
      .locator(".gd-level-list")
      .getByText(/Un passage pour tous$/)
      .click();
    const tab = page
      .locator(".gd-detail-tabs")
      .getByText("Calibrage", { exact: true });
    await tab.click();
    const panel = page.locator(".lc");
    await expect(panel).toContainText("Escorter les jeunes pousses", {
      ignoreCase: true,
    });
    await expect(panel.locator(".lc-estimate")).toContainText("À mesurer");
    await expect(panel.locator(".lc-gap")).toContainText("Pression initiale");
    await expect(panel.locator(".lc-axis i")).toHaveCount(0);
    const target = panel.getByLabel("Difficulté cible");
    await target.press("Home");
    const richness = panel.getByLabel("Richesse tactique cible");
    await richness.selectOption("4");
    await panel.getByLabel("Retard toléré").selectOption("6");
    await panel.getByLabel("Intention de gameplay").selectOption("discovery");
    await panel.getByLabel("Plante à découvrir").selectOption("radish");
    const start = panel.getByRole("button", {
      name: "Calibrer automatiquement",
    });
    if (await panel.getByText("Arrêter", { exact: true }).isVisible())
      await panel.getByText("Arrêter", { exact: true }).click();
    await start.click();
    const apply = panel.getByRole("button", { name: "Appliquer", exact: true });
    await expect
      .poll(
        async () =>
          (await panel.locator('[role="alert"]').count())
            ? "error"
            : (await apply.count()) === 3 && (await apply.first().isEnabled())
              ? "ready"
              : "pending",
        { timeout: 470000, intervals: [800, 1400, 3000] },
      )
      .not.toBe("pending");
    expect(await panel.locator('[role="alert"]').allTextContents()).toEqual([]);
    await expect(panel).toContainText("Pousses blessées");
    await expect(panel.locator(".lc-gap")).toContainText("1 tirage");
    await expect(panel).toContainText("ressentie par les joueurs");
    await expect(panel.locator(".lc-diagnostic .lc-trial")).toHaveCount(7);
    await expect(panel).toContainText("Sans cette plante");
    await expect(panel.locator(".lc-diagnostic .lc-tactics")).toContainText(
      "Choix décisifs",
    );
    await expect(panel.locator(".lc-candidates .lc-tactics")).toHaveCount(2);
    await panel.locator(".lc-diagnostic .lc-tactics summary").first().click();
    await expect(panel.locator(".lc-diagnostic .lc-tactics")).toContainText(
      "Rôle dans les renforts",
    );
    await fs.mkdir(path.join(root, "work"), { recursive: true });
    await panel.locator(".lc-diagnostic .lc-tactics").screenshot({
      path: path.join(root, "work", "tactical-report.png"),
    });
    await panel.locator(".lc-controls").screenshot({
      path: path.join(root, "work", "level-calibration.png"),
    });
    await panel.locator(".lc-comparison").screenshot({
      path: path.join(root, "work", "calibration-options.png"),
    });
    await apply.first().click();
    await expect(panel.locator(".lc-comparison")).toHaveCount(0);
    await expect(panel).not.toContainText("256 ennemis prévus");
    await page.keyboard.press("Control+z");
    await expect(richness).toHaveValue("4");
    await expect(panel.getByLabel("Retard toléré")).toHaveValue("6");
    await expect(panel).toContainText("256 ennemis prévus");
    await expect(target).toHaveValue("1");
    await page
      .locator(".gd-detail-tabs")
      .getByText("Paramètres", { exact: true })
      .click();
    const seeds = page.getByLabel("Graines initiales", { exact: true });
    await seeds.fill("191");
    await seeds.press("Tab");
    await tab.click();
    await expect(target).toHaveValue("1");
    await expect(panel).toContainText("191 graines");
    await expect(panel.locator(".lc-axis i")).toHaveCount(0);
    await expect(panel).toContainText("périmée");
    await expect(panel.getByText("Arrêter", { exact: true })).toBeVisible({
      timeout: 12000,
    });
    await panel.getByText("Arrêter", { exact: true }).click();
    await expect(panel.getByText("Arrêter", { exact: true })).toHaveCount(0);
    await panel.getByText(/Portée et verrous/).click();
    await expect(
      panel.getByLabel("Graines initiales", { exact: true }),
    ).toBeChecked();
    await expect(
      panel.getByLabel("Vague 1", { exact: true }),
    ).not.toBeChecked();
    await page
      .locator(".gd-detail-tabs")
      .getByText("Vagues & ennemis", { exact: true })
      .click();
    const interval = page.getByLabel("Intervalle du groupe 1", { exact: true });
    await interval.fill("3");
    await interval.press("Tab");
    await tab.click();
    await panel.getByText(/Portée et verrous/).click();
    await expect(panel.getByLabel("Vague 1", { exact: true })).toBeChecked();
    await expect(target).toHaveValue("1");
    expect(await fs.readFile(file, "utf8")).toEqual(original);
    expect(errors).toEqual([]);
  } finally {
    await page
      .screenshot({ path: path.join(root, "work", "calibration-check.png") })
      .catch(() => {});
    await app
      .evaluate(({ BrowserWindow }) => {
        for (const win of BrowserWindow.getAllWindows()) win.destroy();
      })
      .catch(() => {});
    await app.close();
    await fs.rm(dir, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 200,
    });
  }
});
