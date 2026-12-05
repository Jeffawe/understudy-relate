// The video's tour of the entry on GitHub: the README, the `relate` tag judges
// look for, and the Relate store itself. Read-only: it goes to each page and
// checks what is there. Kept whole: it is one piece, made for the video.
// (GitHub draws its file tree once or twice depending on the layout, so the
// folders are reached by address rather than by a click that may find a hidden copy.)
import { test, expect } from '@playwright/test';

test('tour the Understudy x Relate repository', async ({ page }) => {
  await page.goto('https://github.com/Jeffawe/understudy-relate');
  await expect(page.getByRole('heading', { name: 'Understudy × Relate' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'How it uses Relate' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'relate', exact: true }).first()).toBeVisible();
  await page.goto('https://github.com/Jeffawe/understudy-relate/tree/main/demo');
  await expect(page).toHaveTitle(/understudy-relate\/demo at main/);
  await page.goto('https://github.com/Jeffawe/understudy-relate/blob/main/demo/memory.rl');
  await expect(page).toHaveTitle(/demo\/memory\.rl at main/);
});
