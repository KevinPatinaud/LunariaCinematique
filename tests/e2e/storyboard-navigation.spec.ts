import { test, expect, _electron, type ElectronApplication } from "@playwright/test";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { seedProject } from "../../src/shared/game/seed.js";
import { newActor, newBubble, newCinematic, newShot, type Asset } from "../../src/shared/model.js";
import { prepareCinematic } from "../../src/shared/geometry.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("storyboard navigation, dialogue selection and history preserve editing context", async () => {
  test.setTimeout(150_000);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lunaria-navigation-"));
  const file = path.join(dir, "film.game.json");
  const profile = path.join(dir, "profile");
  let app: ElectronApplication | undefined;
  try {
    await fs.mkdir(profile);
    await fs.writeFile(path.join(profile, "settings.json"), JSON.stringify({libraryRoot: path.join(root, "example-library")}));
    const project = seedProject();
    const film = newCinematic(), archive = newCinematic();
    film.title = "Le jardin";
    film.category = "Prologue";
    archive.id = "CIN_ARCHIVE";
    archive.title = "Autre version";
    archive.shots[0].bubbles = [{...newBubble(), text:"Nuages anciens"}];
    const asset: Asset = {
      ref: "library://06_ui/dialogues/tooltip_ornate_v01.png", name: "Églantine",
      path: "06_ui/dialogues/tooltip_ornate_v01.png", folder: "06_ui/dialogues",
      kind: "character", url: "", thumbnail: "", bytes: 42, modified: 0,
    };
    film.shots = Array.from({length: 18}, () => newShot(asset.ref));
    const target = film.shots[4];
    const actor = newActor(asset, 1);
    target.actors.push(actor);
    target.bubbles = [
      { ...newBubble(), text: "Les nuages…" },
      { ...newBubble(actor.id), text: "Regarde les nuages !", x: 0.6, y: 0.6 },
    ];
    film.shots[5].name = "La rivière";
    project.levels = [];
    project.campaign = {steps: [], cinematics: []};
    project.cinematics = [prepareCinematic(archive), prepareCinematic(film)];
    project.contentArchives = {cinematics: [archive.id], levels: []};
    const original = JSON.stringify(project);
    await fs.writeFile(file, original);
    const env: NodeJS.ProcessEnv = {...process.env, LUNARIA_E2E: "1", LUNARIA_TEST_USER_DATA: profile};
    delete env.LUNARIA_DEV_URL;
    app = await _electron.launch({args: [root], env: env as Record<string,string>});
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.waitForURL("app://studio/index.html");
    await app.evaluate(({dialog}, target) => {
      dialog.showOpenDialog = async () => ({canceled: false, filePaths: [target]});
    }, file);
    const button = (name: string) => page.getByRole("button", {name, exact:true});
    const current = async (n: number) => {
      const card = page.getByTestId("shot-card-" + (n-1));
      await expect(card).toHaveAttribute("aria-current", "step");
      await expect(card).toBeInViewport({ratio: 0.99});
    };
    await button("Actions du fichier projet").click();
    await button("Ouvrir un projet…").click();
    await expect(page.getByLabel("Titre de la cinématique")).toHaveValue(archive.title);
    await page.locator(".top-actions").getByRole("button", {name:/Toutes les cinématiques/}).click();
    const browser = page.getByRole("dialog", {name:"Toutes les cinématiques"});
    const hits = browser.locator(".dialogue-match");
    const query = browser.getByLabel("Rechercher une cinématique");
    await query.fill("NUAGES");
    await expect(hits).toHaveCount(3);
    await browser.getByLabel("Filtrer par statut d’archivage").selectOption("active");
    await expect(hits).toHaveCount(2);
    await browser.getByLabel("Filtrer par catégorie").selectOption("Prologue");
    await query.fill("eglantine");
    await expect(hits).toHaveCount(1);
    await hits.click();
    await current(5);
    const text = page.getByLabel("Texte de la bulle");
    await expect(text).toHaveValue(target.bubbles[1].text);
    await expect(page.locator(".shot-card.active .shot-name")).toHaveText(target.bubbles[0].text);
    await expect(page.locator(".shot-card.active .shot-composition image")).toHaveCount(2);
    await expect.poll(() => page.locator(".shot-composition").count()).toBeLessThan(18);
    await expect(page.getByTestId("shot-card-5").locator(".shot-name")).toHaveText("La rivière");
    const ids = () => page.locator(".shot-card").evaluateAll(cards => cards.map(c => c.getAttribute("data-shot-id")));
    const order = await ids();
    for (const [width, height] of [[1366,768],[1000,680],[1540,920]]) {
      await page.setViewportSize({width,height});
      await current(5);
      await button("Continuer ce plan").click();
      await current(6);
      await expect(page.locator(".shot-card")).toHaveCount(19);
      await page.keyboard.press("Control+z");
      await current(5);
      await expect(text).toHaveValue(target.bubbles[1].text);
      await page.keyboard.press("Control+y");
      await current(6);
      await page.keyboard.press("Control+z");
      await current(5);
      expect(await ids()).toEqual(order);
    }
    await page.setViewportSize({width:1000, height:680});
    const canvasWidth = () => page.locator(".phone-screen").evaluate(el => el.clientWidth);
    const before = await canvasWidth();
    await button("Agrandir la scène").click();
    await expect(page.locator(".library.panel")).toBeHidden();
    await expect.poll(canvasWidth).toBeGreaterThan(before);
    await expect(text).toHaveValue(target.bubbles[1].text);
    await button("Afficher la bibliothèque").click();
    await expect(page.locator(".library.panel")).toBeVisible();
    await button("Plan suivant").click();
    await current(6);
    await button("Plan précédent").click();
    await current(5);
    await page.getByTestId("shot-card-17").click();
    await expect(button("Plan suivant")).toBeDisabled();
    await page.getByTestId("shot-card-0").click();
    await expect(button("Plan précédent")).toBeDisabled();
    expect(await ids()).toEqual(order);
    await expect(page.locator(".studio-project-state")).toContainText("Projet enregistré");
    expect(await fs.readFile(file,"utf8")).toEqual(original);
    expect(errors).toEqual([]);
  } finally {
    if (app) {
      await app.evaluate(({BrowserWindow}) => {for (const win of BrowserWindow.getAllWindows()) win.destroy()}).catch(() => {});
      await app.close();
    }
    await fs.rm(dir, {recursive:true, force:true, maxRetries:5});
  }
});
