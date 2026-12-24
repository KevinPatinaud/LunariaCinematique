import { test, expect, _electron, type ElectronApplication } from "@playwright/test";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { seedProject } from "../../src/shared/game/seed.js";
import { newCinematic, newShot, newBubble } from "../../src/shared/model.js";
import { newTextAnimation } from "../../src/shared/textAnimation.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("Editing and undo keep playback times consistent in the strip, browser and campaign", async () => {
  test.setTimeout(90000);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lunaria-timing-"));
  const file = path.join(dir, "timing.game.json");
  let app: ElectronApplication | undefined;
  try {
    const project = seedProject();
    const film = newCinematic();
    film.schemaVersion = 3;
    film.title = "Lecture témoin";
    film.shots = [3.5, 2.5].map(seconds => {
      const shot = newShot();
      shot.duration = 1;
      shot.dialogueStart = 0;
      const bubble = newBubble();
      bubble.text = "Bonjour !";
      bubble.textAnimation = { ...newTextAnimation(), speed: 9 };
      bubble.advance.seconds = seconds;
      shot.bubbles.push(bubble);
      return shot;
    });
    const extra = newCinematic();
    extra.id = "OUTSIDE";
    extra.shots[0].duration = 120;
    project.cinematics = [film, extra];
    project.campaign = {
      cinematics: [{ id: "intro", documentId: film.id, title: film.title, file: "intro.json" }],
      steps: [{ id: "first", kind: "cinematic", cinematicId: "intro", skippable: true }],
    };
    const original = JSON.stringify(project);
    await fs.writeFile(file, original);
    const env: NodeJS.ProcessEnv = { ...process.env, LUNARIA_E2E: "1", LUNARIA_TEST_USER_DATA: path.join(dir, "profile") };
    delete env.LUNARIA_DEV_URL;
    app = await _electron.launch({ args: [root], env: env as Record<string, string> });
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.waitForURL("app://studio/index.html");
    await app.evaluate(({ dialog }, target) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] });
    }, file);
    await page.getByRole("button", { name: "Actions du fichier projet" }).click();
    await page.getByRole("button", { name: "Ouvrir un projet…", exact: true }).click();
    await expect(page.getByLabel("Titre de la cinématique")).toHaveValue(film.title);
    const strip = page.locator(".storyboard-timing");
    const plan = page.getByTestId("shot-card-0");
    await plan.click();
    await expect(plan).toContainText("Min. 1 s");
    await expect(plan).toContainText("Auto 3,5 s");
    await expect(page.locator(".plan-timing-hint")).toContainText("Dialogues +2,5 s");
    await expect(strip.locator(".timing-minimum")).toContainText("2 s");
    await expect(strip.locator(".timing-automatic")).toContainText("6 s");
    const input = page.getByLabel("Durée du plan", { exact: true });
    await input.fill("4,5");
    await input.press("Enter");
    await expect(strip.locator(".timing-minimum")).toContainText("5,5 s");
    await expect(strip.locator(".timing-automatic")).toContainText("7 s");
    await expect(page.locator(".plan-timing-hint")).not.toContainText("Dialogues");
    await page.locator(".top-actions").getByRole("button", { name: /Toutes les cinématiques/ }).click();
    const browser = page.getByRole("dialog", { name: "Toutes les cinématiques" });
    const row = browser.locator(".cinematics-browser-row").first();
    await expect(row.locator(".timing-minimum")).toContainText("5,5 s");
    await expect(row.locator(".timing-automatic")).toContainText("7 s");
    await expect(row.locator(".timing-reason")).toContainText("Dialogues +1,5 s");
    await browser.getByRole("button", { name: "Fermer" }).click();
    const audit = page.locator(".gd-audit-kpis");
    const nav = page.locator(".studio-sections");
    await nav.getByRole("button", { name: /^Audit/ }).click();
    await expect(audit.locator(".timing-automatic")).toContainText("7 s");
    await nav.getByRole("button", { name: /^Cinématiques/ }).click();
    await page.keyboard.press("Control+z");
    await expect(strip.locator(".timing-automatic")).toContainText("6 s");
    await nav.getByRole("button", { name: /^Audit/ }).click();
    await expect(audit.locator(".timing-minimum")).toContainText("2 s");
    await expect(audit.locator(".timing-automatic")).toContainText("6 s");
    await expect(audit.locator(".timing-reason")).toContainText("Dialogues +4 s");
    await nav.getByRole("button", { name: /^Cinématiques/ }).click();
    await plan.click();
    await page.getByTestId(`layer-${film.shots[0].bubbles[0].id}`).locator(".layer-select").click();
    await expect(page.getByText("Temps de lecture, écriture comprise (s)")).toBeVisible();
    await expect(page.getByText(/Le texte complet reste visible au moins 1,5 s/)).toBeVisible();
    const speed = page.getByLabel("Vitesse d’écriture", { exact: true });
    await speed.fill("3");
    await speed.press("Enter");
    await expect(plan).toContainText("Auto 4,5 s");
    await expect(page.getByLabel("Temps de lecture", { exact: true })).toHaveValue("3.5");
    expect(await fs.readFile(file, "utf8")).toEqual(original);
    expect(errors).toEqual([]);
  } finally {
    if (app) {
      await app.evaluate(({ BrowserWindow }) => {
        for (const win of BrowserWindow.getAllWindows()) win.destroy();
      }).catch(() => {});
      await app.close();
    }
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
