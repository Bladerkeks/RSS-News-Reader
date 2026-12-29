import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const url = pathToFileURL('dist/index.html').href;

describe('Prototyp im Browser', () => {
  let browser;
  let page;
  let errors;

  before(async () => {
    browser = await chromium.launch();
  });
  after(() => browser.close());
  beforeEach(async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
    await context.route(/^https?:/, (route) => route.abort());
    page = await context.newPage();
    page.setDefaultTimeout(5000);
    errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url);
    await page.getByText('2 neue News geladen').waitFor();
  });

  const cards = () => page.locator('[data-article]');
  const firstId = () => cards().first().getAttribute('data-article');
  const tab = (name) =>
    page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name }).click();
  const menu = () => page.getByRole('navigation', { name: 'Kategorien' });
  const openMenu = () => page.getByRole('button', { name: 'Kategorien ausklappen' }).click();
  async function select(name) {
    await openMenu();
    await menu().getByRole('button', { name }).click();
  }
  async function drag(distance) {
    const id = await firstId();
    const box = await cards().first().boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + 30];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + distance, y, { steps: 6 });
    await page.mouse.up();
    return id;
  }
  const gone = (id) => page.locator(`[data-article="${id}"]`).waitFor({ state: 'detached' });

  it('swipt nach links, macht es rückgängig und öffnet dabei nichts', async () => {
    const id = await drag(-250);
    await gone(id);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    assert.equal(await firstId(), id);
    assert.equal(await page.locator('.browser').count(), 0);
    assert.deepEqual(errors, []);
  });

  it('swipt nach rechts in die Leseliste und behält sie nach dem Neuladen', async () => {
    const id = await drag(250);
    await gone(id);
    await page.reload();
    await tab('Leseliste');
    assert.equal(await firstId(), id);
  });

  it('lässt die Kachel bei kurzem Ziehen stehen', async () => {
    const box = await cards().first().boundingBox();
    const id = await firstId();
    await page.mouse.move(box.x + 100, box.y + 30);
    await page.mouse.down();
    await page.mouse.move(box.x + 130, box.y + 30, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    assert.equal(await firstId(), id);
    assert.equal(await page.locator('.browser').count(), 0);
  });

  it('öffnet eine News und kehrt zur Liste zurück', async () => {
    await cards().first().locator('.card-main').click();
    await page.locator('.browser').waitFor();
    await page.getByRole('button', { name: 'Zurück zu den News' }).click();
    assert.match(await cards().first().innerText(), /gelesen/);
  });

  it('sucht mit Tippfehler in der Kategorie und überall', async () => {
    await select(/^Gaming/);
    await page.getByRole('button', { name: 'Suchen', exact: true }).click();
    await page.getByRole('searchbox').fill('Sprachmodel');
    await page.getByText('0 Treffer').waitFor();
    await page.getByRole('button', { name: 'Alle Kategorien', exact: true }).click();
    await page.getByText('2 Treffer').waitFor();
  });

  it('legt eine Kategorie an und fügt über den Plus-Button eine Quelle hinzu', async () => {
    await select('Neue Kategorie');
    await page.getByLabel('Name', { exact: true }).fill('Garten');
    await page.getByRole('button', { name: 'Anlegen' }).click();
    await page.getByText('Noch keine Quellen').waitFor();
    await page.getByRole('button', { name: 'Quelle hinzufügen' }).click();
    await page.getByLabel('Website oder Feed-Adresse').fill('unsinn');
    await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
    await page.getByText('keine gültige Adresse').waitFor();
    await page.getByLabel('Website oder Feed-Adresse').fill('beispiel.de');
    await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
    await page.getByText('Beispiel-News 1 von beispiel.de').waitFor();
    assert.equal(await cards().count(), 2);
  });

  it('lernt aus Swipes und lässt sich zurücksetzen', async () => {
    await page.getByLabel('Sortierung').selectOption('topic');
    // AI-News kommen zuerst: sechsmal interessant, dann Gaming zweimal nicht.
    for (let i = 0; i < 6; i += 1) await gone(await drag(250));
    await select(/^Gaming/);
    for (let i = 0; i < 2; i += 1) await gone(await drag(-250));
    await page.getByText('„Für dich“ ist jetzt aktiv').waitFor();
    await select(/^Alle News/);
    await page.getByLabel('Sortierung').selectOption('forYou');
    assert.match(await cards().first().locator('.meta').innerText(), / · AI · /);

    await tab('Einstellungen');
    assert.equal(await page.locator('#likes').innerText(), '6');
    await page.getByRole('button', { name: 'Präferenzen löschen' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    assert.equal(await page.locator('#likes').innerText(), '0');
    await tab('Leseliste');
    assert.equal(await cards().count(), 6);
  });

  it('beachtet die Verbindung beim Aktualisieren', async () => {
    await tab('Einstellungen');
    const hour = page.getByRole('button', { name: '1 Stunde vergehen lassen' });
    await page.getByLabel('Mobil', { exact: true }).check();
    await hour.click();
    await page.getByText('Im Hintergrund nichts geladen').waitFor();
    await page.getByLabel('Mit jeder Verbindung').check();
    await hour.click();
    await page.getByText('3 neue News geladen').waitFor();
    await page.getByLabel('Offline').check();
    await page.getByRole('button', { name: 'App neu öffnen' }).click();
    await page.getByText('Keine Verbindung').waitFor();
  });

  it('löscht eine Kategorie nur nach Rückfrage', async () => {
    await tab('Quellen');
    await page.getByRole('button', { name: 'Gaming löschen' }).click();
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    assert.equal(await page.getByRole('region', { name: 'Gaming' }).count(), 1);
    await page.getByRole('button', { name: 'Gaming löschen' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    assert.equal(await page.getByRole('region', { name: 'Gaming' }).count(), 0);
  });

  it('läuft auf schmalen Bildschirmen nicht seitlich über', async () => {
    await page.setViewportSize({ width: 360, height: 700 });
    for (const name of ['News', 'Leseliste', 'Quellen', 'Einstellungen']) {
      await tab(name);
      const overflow = await page.evaluate(() => {
        const area = document.querySelector('.scroll-area');
        return Math.max(
          document.documentElement.scrollWidth - innerWidth,
          area.scrollWidth - area.clientWidth,
        );
      });
      assert.ok(overflow <= 0, `${name} läuft um ${overflow}px über`);
    }
    assert.deepEqual(errors, []);
  });

  it('zeigt das Handy im breiten Fenster vollständig', async () => {
    for (const [width, height] of [
      [1000, 800],
      [720, 620],
    ]) {
      await page.setViewportSize({ width, height });
      const box = await page.locator('.device').boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= height, `${width}x${height}: ${box.height}px`);
      assert.ok(box.x >= 0 && box.x + box.width <= width);
    }
    await page.getByText('Prototyp mit erfundenen Beispiel-News').waitFor();
  });

  it('klappt das Seitenmenü ein und aus und filtert nach einer Quelle', async () => {
    await openMenu();
    assert.equal(
      await menu()
        .getByRole('button', { name: /^Pixelkurier/ })
        .count(),
      0,
    );
    await menu().getByRole('button', { name: 'Quellen von Gaming' }).click();
    await menu()
      .getByRole('button', { name: /^Pixelkurier/ })
      .click();
    await menu().waitFor({ state: 'hidden' });
    await page.getByRole('heading', { name: 'Pixelkurier' }).waitFor();
    assert.equal(await cards().count(), 4);
    await openMenu();
    await page.keyboard.press('Escape');
    await menu().waitFor({ state: 'hidden' });
    await openMenu();
    await page.mouse.click(380, 400);
    await menu().waitFor({ state: 'hidden' });
  });

  it('zeigt auf dem Tablet das Menü neben mehreren Spalten', async () => {
    const context = await browser.newContext({
      viewport: { width: 1180, height: 800 },
      hasTouch: true,
      isMobile: true,
    });
    await context.route(/^https?:/, (route) => route.abort());
    page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url);
    await page.locator('[data-layout="expanded"]').waitFor();
    assert.equal(await page.locator('.intro').isVisible(), false);
    const columns = async () => {
      const lefts = await cards().evaluateAll((all) => all.map((card) => card.offsetLeft));
      return new Set(lefts).size;
    };
    assert.equal(await columns(), 2);
    await menu()
      .getByRole('button', { name: /^Gaming/ })
      .click();
    assert.equal(await menu().isVisible(), true);
    await page.getByRole('button', { name: 'Kategorien einklappen' }).click();
    await menu().waitFor({ state: 'hidden' });
    await page.waitForTimeout(300);
    assert.equal(await columns(), 3);

    await page.setViewportSize({ width: 800, height: 1100 });
    await page.locator('[data-layout="medium"]').waitFor();
    await openMenu();
    await menu().getByRole('button', { name: /^AI/ }).click();
    await menu().waitFor({ state: 'hidden' });
    assert.equal(await columns(), 2);
    for (const name of ['Leseliste', 'Quellen', 'Einstellungen']) {
      await tab(name);
      const overflow = await page
        .locator('.scroll-area')
        .evaluate((area) => area.scrollWidth - area.clientWidth);
      assert.ok(overflow <= 0, `${name} läuft um ${overflow}px über`);
    }
    assert.deepEqual(errors, []);
  });

  it('zeigt nur Text und klappt den Anriss in der Kachel auf', async () => {
    const card = cards().first();
    assert.equal(await card.locator('img, .tile').count(), 0);
    const summary = card.locator('.summary');
    const before = (await summary.boundingBox()).height;
    await card.getByRole('button', { name: /^Mehr lesen/ }).click();
    assert.ok((await summary.boundingBox()).height > before);
    assert.equal(await page.locator('.browser').count(), 0);
    await card.getByRole('button', { name: /^Weniger/ }).click();
    assert.equal((await summary.boundingBox()).height, before);
  });

  it('bringt Vorschläge mit, die sich bearbeiten, löschen und zurückholen lassen', async () => {
    await select(/^Nachrichten/);
    await page.getByText('Quellen sind eingerichtet').waitFor();
    await tab('Quellen');
    await page.getByRole('button', { name: 'WELT bearbeiten', exact: true }).click();
    await page.getByLabel('Name', { exact: true }).fill('Welt');
    await page.getByLabel('Kategorie', { exact: true }).selectOption({ label: 'Sport' });
    await page.getByRole('button', { name: 'Speichern' }).click();
    await page
      .getByRole('region', { name: 'Sport' })
      .getByRole('button', { name: 'Welt bearbeiten', exact: true })
      .waitFor();
    await page.getByRole('button', { name: 'Nachrichten löschen', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    const region = page.getByRole('region', { name: 'Nachrichten', exact: true });
    await region.waitFor({ state: 'detached' });
    await page.reload();
    await tab('Quellen');
    assert.equal(await region.count(), 0);
    await page.getByRole('button', { name: '4 Quellen zurückholen' }).click();
    await region.waitFor();
    assert.deepEqual(errors, []);
  });
});
