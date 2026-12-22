import { test, expect, _electron, type ElectronApplication } from "@playwright/test";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { seedProject } from "../../src/shared/game/seed.js";
import { newBubble, newCinematic } from "../../src/shared/model.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("only right-click opens shot actions on the targeted card and preserves history", async ({}, info) => {
  test.setTimeout(90_000);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lunaria-shot-actions-"));
  const file = path.join(dir, "film.game.json");
  const profile = path.join(dir, "profile");
  let app: ElectronApplication | undefined;
  try {
    await fs.mkdir(profile);
    await fs.writeFile(path.join(profile, "settings.json"), JSON.stringify({ libraryRoot: path.join(root, "example-library") }));
    const project = seedProject();
    const film = newCinematic();
    const first = film.shots[0];
    first.name = "Dans la serre";
    first.background.asset = "library://01_europe/lunaria/interieur_serre/greenhouse_aisle_wide_variant_v01.png";
    first.bubbles = [{ ...newBubble(), text: "Quelqu’un est là ?" }];
    project.cinematics = [film];
    project.levels = [];
    project.campaign = { steps: [], cinematics: [] };
    await fs.writeFile(file, JSON.stringify(project));
    const env: NodeJS.ProcessEnv = { ...process.env, LUNARIA_E2E: "1", LUNARIA_TEST_USER_DATA: profile };
    delete env.LUNARIA_DEV_URL;
    app = await _electron.launch({ args: [root], env: env as Record<string, string> });
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.waitForURL("app://studio/index.html");
    await app.evaluate(({ dialog }, target) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] });
      dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false });
    }, file);
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const card = (index: number) => page.getByTestId("shot-card-" + index);
    const rightClick = (index: number) => card(index).click({ button: "right" });
    const menu = page.getByRole("menu", { name: /Actions du plan/ });
    const action = (name: string) => menu.getByRole("menuitem", { name, exact: true });
    const ids = () => page.locator(".shot-card").evaluateAll(cards => cards.map(c => c.getAttribute("data-shot-id")));
    await button("Actions du fichier projet").click();
    await button("Ouvrir un projet…").click();
    await expect(card(0)).toHaveAttribute("data-shot-id", first.id);
    await page.locator('.layer-row[data-role="bubble"] .layer-select').click();
    await rightClick(0);
    await expect(action("Supprimer")).toBeDisabled();
    await expect(action("Dupliquer")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(action("Continuer ce plan")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu).toBeHidden();
    await expect(card(1)).toHaveAttribute("aria-current", "step");
    await expect(card(1).locator(".shot-bubbles")).toHaveCount(0);
    const original = await ids();

    await card(0).click();
    await expect(card(0)).toHaveAttribute("aria-current", "step");
    await expect(menu).toBeHidden();
    await card(0).click();
    await expect(menu).toBeHidden();
    await card(1).press("Enter");
    await expect(card(1)).toHaveAttribute("aria-current", "step");
    await expect(menu).toBeHidden();
    await card(1).press("Space");
    await expect(menu).toBeHidden();
    await rightClick(1);
    await expect(menu).toHaveAccessibleName("Actions du plan 02");
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(card(1)).toBeFocused();
    await rightClick(0);
    await expect(menu).toHaveAccessibleName("Actions du plan 01");
    await page.getByLabel("Nom du plan", { exact: true }).click();
    await expect(menu).toBeHidden();
    await expect(card(0)).toHaveAttribute("aria-current", "step");

    await page.setViewportSize({ width: 1000, height: 800 });
    await rightClick(0);
    await expect(menu).toBeVisible();
    await card(1).click();
    await expect(menu).toBeHidden();
    await expect(card(1)).toHaveAttribute("aria-current", "step");
    await rightClick(1);
    await expect(menu).toHaveAccessibleName("Actions du plan 02");
    await rightClick(0);
    await expect(menu).toHaveAccessibleName("Actions du plan 01");
    await expect(menu).toBeInViewport({ ratio: 0.99 });
    const heading = await page.locator(".storyboard-heading").boundingBox();
    const popup = await menu.boundingBox();
    expect(popup!.y + popup!.height).toBeLessThanOrEqual(heading!.y);
    expect(popup!.x).toBeGreaterThanOrEqual(heading!.x - 1);
    await expect(card(0)).toHaveAttribute("aria-expanded", "true");
    await expect(card(1)).toHaveAttribute("aria-expanded", "false");
    await page.screenshot({ path: info.outputPath("shot-menu.png") });
    await action("Dupliquer").click();
    await expect(menu).toBeHidden();
    await button("Dupliquer le plan").click();
    await expect(card(1)).toHaveAttribute("aria-current", "step");
    await expect(card(1).locator(".shot-bubbles")).toHaveText("1");
    const copy = await card(1).getAttribute("data-shot-id");
    expect(copy).toBeTruthy();
    expect(original).not.toContain(copy);
    const withCopy = [first.id, copy, original[1]];
    expect(await ids()).toEqual(withCopy);

    await rightClick(1);
    await action("Supprimer").click();
    await expect(card(1)).toBeEnabled();
    expect(await ids()).toEqual(withCopy);
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
    });
    await rightClick(0);
    await action("Supprimer").click();
    await expect.poll(ids).toEqual([copy, original[1]]);
    await page.keyboard.press("Control+z");
    await expect.poll(ids).toEqual(withCopy);

    await page.setViewportSize({ width: 1462, height: 900 });
    await rightClick(1);
    await expect(menu).toHaveAccessibleName("Actions du plan 02");
    const target = await card(1).boundingBox();
    const widePopup = await menu.boundingBox();
    expect(Math.abs(widePopup!.x + widePopup!.width / 2 - target!.x - target!.width / 2)).toBeLessThan(1);
    await page.screenshot({ path: info.outputPath("shot-menu-wide.png") });
    await action("Lire depuis ce plan").click();
    await expect(page.locator(".canvas-topline")).toContainText("Lecture · Plan 02");
    await expect(menu).toBeHidden();
    await expect(card(0)).toBeDisabled();
    await button("Quitter l’aperçu").click();
    await card(0).dragTo(card(1));
    await expect.poll(ids).toEqual([copy, first.id, original[1]]);
    await expect(menu).toBeHidden();
    expect(errors).toEqual([]);
  } finally {
    if (app) {
      await app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) w.destroy(); }).catch(() => {});
      await app.close();
    }
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
