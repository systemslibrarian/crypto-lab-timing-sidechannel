import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const program = (path: string): string =>
  readFileSync(new URL(`../python/${path}`, import.meta.url), 'utf8');

/* ---------- This lab ---------- */

const LAB = {
  kind: 'Recover',
  level: 'Advanced',
  kit: 'timing-sidechannel-python-kit.zip',
  reading: '#further-reading',
  readingItems: 1,
  define: 'def recover(oracle) -> str:',
  /** Programs that break a rule of the game, and words the error must contain. The unit tests cover the other rules. */
  misuse: [
    { body: 'return oracle.info("length")["alphabet"][:12]', says: /nothing between the parentheses/ },
    { body: 'return str(oracle.measure("short"))', says: /exactly 12 characters .* has the length 5/ },
    { body: 'return str(oracle.measure(b"a" * 12))', says: /needs one guess as text \(str\), but it is bytes/ },
    { body: 'return str([oracle.measure("a" * 12) for _ in range(457)])', says: /allows 456 oracle calls/ },
    { body: 'return b"a" * 12', says: /must return the secret as text .*\.decode\("ascii"\)/ },
    { body: 'return "aaa"', says: /exactly 12 characters .* has the length 3/ },
    { body: 'return "A" * 12', says: /has a character that is not in the alphabet/ },
  ],
};

/** The control keeps the first candidate at every position, whatever its count is. */
const EXERCISES = [
  {
    id: 'timing-early-exit',
    starter: program('starters/early_exit.py'),
    solution: program('solutions/early_exit.py'),
    control: program('solutions/early_exit.py').replace('examined > position + 1', 'examined > 0'),
    controlSays: 'Not the hidden secret',
  },
];

/** The exercise in which the worked program is meant to lose: only a guess of the whole secret is left. */
const CONSTANT_TIME = {
  id: 'timing-constant-time',
  starter: program('starters/constant_time.py'),
  solution: program('solutions/constant_time.py'),
};

test.describe('Python Challenge in this lab', () => {
  test.describe.configure({ timeout: 300_000 });

  test('with the constant-time comparison every count is 13, and no program finds the secret', async ({ page }) => {
    await page.goto('./#challenge');
    await page.locator('#student-exercise').selectOption(CONSTANT_TIME.id);
    await expect(page.locator('#student-code')).toHaveValue(CONSTANT_TIME.starter);
    expect(CONSTANT_TIME.starter).toContain(LAB.define);
    // Theory for all three programs: 1 win in 9 × 10¹⁸ games.
    expect(await wins(page, CONSTANT_TIME.starter)).toBe(0);
    await expect(page.locator('#student-output')).toContainText('bytes examined: 13');

    expect(await wins(page, CONSTANT_TIME.solution)).toBe(0);
    await expect(page.locator('#student-output')).toContainText(`[${Array(38).fill(13).join(', ')}]`);
    await expect(page.locator('#student-trial')).toContainText('The constant-time comparison examines 13 bytes for every guess');
    await expect(page.locator('#student-trial')).toContainText('Guesses measured: 38.');

    // The program of the first exercise takes the first candidate at every position.
    expect(await wins(page, EXERCISES[0]!.solution)).toBe(0);
    await expect(page.locator('#student-trial')).toContainText('Your program returned “aaaaaaaaaaaa”');
    await expect(page.locator('#student-trial')).toContainText('Guesses measured: 12.');

    await page.locator('#student-worked summary').click();
    await expect(page.locator('#student-worked-code')).toHaveText(CONSTANT_TIME.solution);
  });

  test('Section 3 makes 456 measurements, as many as one game allows', async ({ page }) => {
    await page.goto('.');
    await page.getByRole('radio', { name: /^Idealised/ }).check();
    await page.locator('#s3-run').click();
    await expect(page.locator('#s3-run')).toBeEnabled({ timeout: 60_000 });
    await expect(page.locator('main')).toContainText(/\b456\b[^.]*measurements/);
    await expect(page.locator('#challenge')).toContainText('at most 456 times in one game (12 × 38 = 456)');
  });

  test('the quick reference describes text, and the list of calls scrolls in its own box', async ({ page }) => {
    await page.goto('./#challenge');
    const reference = page.locator('#student-python-reference');
    await reference.locator('summary').click();
    await expect(reference.locator('li').first()).toContainText('recover(oracle) returns the secret as text (str), not bytes');
    await expect(reference).not.toContainText('returns bytes');
    await expect(reference).not.toContainText('byte format on the card');
    await expect(reference.locator('li').nth(1)).toContainText('count = oracle.measure(guess)');
    await expect(reference).not.toContainText('oracle.encrypt');

    expect(await wins(page, EXERCISES[0]!.solution)).toBe(10);
    const calls = page.getByRole('region', { name: 'Calls in the last game' });
    const size = await calls.evaluate((box) => ({ shown: box.clientHeight, all: box.scrollHeight }));
    expect(size.shown).toBeLessThan(500);
    expect(size.all).toBeGreaterThan(size.shown);
    await calls.focus();
    await page.keyboard.press('End');
    await expect.poll(() => calls.evaluate((box) => box.scrollTop)).toBeGreaterThan(0);
  });

  test('a direct link, an old link and a share link land on the panel, below the page header', async ({ page, context }) => {
    const expectLanding = async (opened: Page): Promise<void> => {
      const space = () => opened.evaluate(() =>
        document.querySelector('#challenge')!.getBoundingClientRect().top
          - document.querySelector('.cl-topbar')!.getBoundingClientRect().bottom);
      await expect.poll(space).toBeLessThan(60);
      expect(await space()).toBeGreaterThanOrEqual(0);
    };
    await page.goto('./#challenge');
    await expectLanding(page);
    await page.locator('#student-share').click();
    for (const address of ['./#student-adversary', './#attack-challenge']) {
      const old = await context.newPage();
      await old.goto(address);
      await expect(old).toHaveURL(/#challenge$/);
      await expectLanding(old);
      await old.close();
    }
    const shared = await context.newPage();
    await shared.goto(await page.locator('#student-share-link').inputValue());
    await expect(shared).toHaveURL(/#share=/);
    await expectLanding(shared);
  });
});

/* ---------- The same in every lab ---------- */

const FIRST = EXERCISES[0]!;
const RUNTIME = { timeout: 120_000 };

/** Start a run and wait for that run, not an earlier one, to finish. */
async function run(page: Page, source: string, trials = 10): Promise<string> {
  const state = page.locator('#student-state');
  const previous = await state.getAttribute('data-run-id');
  await page.locator('#student-code').fill(source);
  await page.locator('#student-trials').fill(String(trials));
  await page.locator('#student-run').click();
  await expect(state).not.toHaveAttribute('data-run-id', previous ?? '', RUNTIME);
  await expect(state).toHaveAttribute('data-state', /^(complete|error)$/, RUNTIME);
  return (await state.getAttribute('data-state'))!;
}

async function wins(page: Page, source: string, trials = 10): Promise<number> {
  const state = await run(page, source, trials);
  expect(state, await page.locator('#student-state').innerText()).toBe('complete');
  await expect(page.locator('#student-completed')).toHaveText(String(trials));
  return Number(await page.locator('#student-wins').textContent());
}

async function expectError(page: Page, source: string, says: string | RegExp): Promise<void> {
  expect(await run(page, source)).toBe('error');
  await expect(page.locator('#student-state')).toContainText(says);
  await expect(page.locator('#student-wins')).toHaveText('0');
}

test.describe('Python Challenge', () => {
  test.describe.configure({ timeout: 180_000 });

  test('the panel has the shared layout and loads no Python before the first run', async ({ page }) => {
    const runtimeRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/pyodide/')) runtimeRequests.push(request.url());
    });
    await page.goto('.');
    await expect(page.locator('.cl-hero + .challenge-callout a')).toHaveText(
      '🎯 Challenge — write your own attack in Python and measure it →',
    );
    await page.locator('.challenge-callout a').click();
    await expect(page).toHaveURL(/#challenge$/);
    await expect(page.locator('#challenge h2').first()).toHaveText('Challenge');
    await expect(page.locator('#challenge h2').first()).toBeInViewport();
    await expect(page.locator('.challenge-kind')).toHaveText(LAB.kind);
    await expect(page.locator('.challenge-level')).toHaveText(LAB.level);
    // The panel stands after every exhibit and before the page's footer and its reading list.
    expect(await page.evaluate((reading) => {
      const panel = document.querySelector('#challenge')!;
      const before = (selector: string) =>
        Boolean(panel.compareDocumentPosition(document.querySelector(selector)!) & Node.DOCUMENT_POSITION_FOLLOWING);
      return { count: document.querySelectorAll('#challenge').length, footer: before('footer'), reading: before(reading) };
    }, LAB.reading)).toEqual({ count: 1, footer: true, reading: true });
    // The reading list keeps every entry that it had. Later additions are welcome.
    expect(await page.locator(`${LAB.reading} li`).count()).toBeGreaterThanOrEqual(LAB.readingItems);
    await expect(page.locator('#challenge')).toHaveAttribute('data-runner-release', '2026.12.10.1');
    await expect(page.locator('#challenge')).toHaveAttribute('data-pyodide-version', '314.0.8');
    expect(
      await page.locator('[data-challenge-part]').evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLElement).dataset.challengePart),
      ),
    ).toEqual(['title', 'goal', 'intro', 'reference', 'editor', 'execution', 'results', 'solution', 'share', 'kit']);

    for (const exercise of EXERCISES) {
      if (EXERCISES.length > 1) await page.locator('#student-exercise').selectOption(exercise.id);
      await expect(page.locator('#student-code')).toHaveValue(exercise.starter);
      expect(exercise.starter).toContain(LAB.define);
    }
    const kit = page.locator('#student-python-kit a');
    await expect(kit).toHaveAttribute('href', LAB.kit);
    const file = await page.request.get(new URL(LAB.kit, page.url()).href);
    expect(file.status()).toBe(200);
    expect((await file.body()).subarray(0, 2).toString()).toBe('PK');
    expect(runtimeRequests).toEqual([]);
  });

  test('earlier Challenge links open the same panel', async ({ page }) => {
    for (const anchor of ['student-adversary', 'attack-challenge']) {
      await page.goto(`./#${anchor}`);
      await expect(page).toHaveURL(/#challenge$/);
      await expect(page.locator('#challenge h2').first()).toBeInViewport();
    }
    await page.evaluate(() => { location.hash = '#attack-challenge'; });
    await expect(page).toHaveURL(/#challenge$/);
  });

  for (const exercise of EXERCISES) {
    test(`${exercise.id}: the solution wins every game, the starter and the control win none`, async ({ page }) => {
      await page.goto('./#challenge');
      if (EXERCISES.length > 1) await page.locator('#student-exercise').selectOption(exercise.id);
      expect(await wins(page, exercise.starter)).toBe(0);
      expect(await wins(page, exercise.control)).toBe(0);
      await expect(page.locator('#student-trial')).toContainText(exercise.controlSays);
      expect(await wins(page, exercise.solution)).toBe(10);
      await expect(page.locator('#student-success')).toHaveText(/100/);

      // The solution on the page is the program that was just measured.
      await page.locator('#student-worked summary').click();
      await expect(page.locator('#student-worked-code')).toHaveText(exercise.solution);
      await page.locator('#student-load-worked').click();
      await expect(page.locator('#student-code')).toHaveValue(exercise.solution);
    });
  }

  test('a result stays until the program really changes, and every run is new', async ({ page }) => {
    await page.goto('./#challenge');
    const state = page.locator('#student-state');
    expect(await wins(page, FIRST.solution)).toBe(10);
    const first = (await state.getAttribute('data-run-id'))!;
    await page.locator('#student-code').dispatchEvent('input');
    await page.locator('#student-trials').dispatchEvent('input');
    await expect(state).toHaveAttribute('data-state', 'complete');
    await expect(state).toHaveAttribute('data-run-id', first);

    await page.locator('#student-code').fill(`${FIRST.solution}\n# a real change\n`);
    await expect(state).toHaveAttribute('data-state', 'retired');
    await expect(state).toContainText('Run again');

    await page.locator('#student-run').click();
    await expect(state).not.toHaveAttribute('data-run-id', first);
    const second = (await state.getAttribute('data-run-id'))!;
    await page.locator('#student-run').dispatchEvent('click');
    await expect(state).toHaveAttribute('data-state', 'complete', RUNTIME);
    await expect(state).toHaveAttribute('data-run-id', second);
  });

  test('breaking a rule of the game is an error, never a win, and the next run is clean', async ({ page }) => {
    await page.goto('./#challenge');
    for (const { body, says } of LAB.misuse) {
      await expectError(page, `${LAB.define}\n    ${body}\n`, says);
    }
    expect(await wins(page, FIRST.solution)).toBe(10);
  });

  test('exceptions, missing answers and endless loops are named, and the next run is clean', async ({ page }) => {
    await page.goto('./#challenge');
    await expectError(page, `${LAB.define}\n    raise RuntimeError("student marker")\n`, 'student marker');
    await expectError(page, `${LAB.define}\n    pass\n`, 'finished without returning anything');
    await expectError(page, `${LAB.define}\n    while True:\n        pass\n`, 'exceeded its 4000 ms time limit');
    expect(await wins(page, FIRST.solution)).toBe(10);
  });

  test('when Python cannot load, the page says so and still offers the kit', async ({ page }) => {
    await page.route('**/pyodide/**', (route) => route.abort());
    await page.goto('./#challenge');
    await expectError(page, FIRST.solution, 'Python could not be loaded');
    await expect(page.locator('#student-python-kit a')).toBeVisible();
  });

  test('shared links carry the program without running it, and bad links are refused', async ({ page, context }) => {
    await page.goto('./#challenge');
    await page.locator('#student-code').fill(FIRST.control);
    await page.locator('#student-share').click();
    const link = await page.locator('#student-share-link').evaluate((node) =>
      (node as HTMLInputElement).value || (node as HTMLAnchorElement).href || node.textContent || '',
    );
    expect(link).toContain('#share=');

    await page.locator('#student-code').fill(`# ${'x'.repeat(9000)}\n${FIRST.control}`);
    await page.locator('#student-share').click();
    await expect(page.locator('#student-share-status')).toContainText('too long to share as a link');
    await expect(page.locator('#student-share-link')).toBeHidden();

    for (const [url, opened] of [[link, true], [`${page.url().split('#')[0]}#share=not-really-base64!!`, false]] as const) {
      const other = await context.newPage();
      const requested: string[] = [];
      other.on('request', (request) => requested.push(request.url()));
      await other.goto(url);
      if (opened) await expect(other.locator('#student-code')).toHaveValue(FIRST.control);
      else await expect(other.locator('#student-share-status')).toContainText('damaged');
      await expect(other.locator('#student-completed')).toHaveText('0');
      expect(requested.some((request) => request.includes('/pyodide/'))).toBe(false);
      await other.close();
    }
  });

  for (const [name, width] of [['desktop', 1280], ['phone', 380], ['small phone', 320]] as const) {
    test(`the finished panel passes axe and fits a ${name} screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('./#challenge');
      expect(await wins(page, FIRST.solution)).toBe(10);
      await page.locator('#student-worked summary').click();
      const results = await new AxeBuilder({ page }).include('#challenge').include(LAB.reading).analyze();
      expect(results.violations).toEqual([]);
      const tooWide = await page.locator(`#challenge, ${LAB.reading}`).evaluateAll((nodes) =>
        nodes.filter((node) => node.scrollWidth > node.clientWidth + 1).map((node) => node.id),
      );
      expect(tooWide).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  }
});
