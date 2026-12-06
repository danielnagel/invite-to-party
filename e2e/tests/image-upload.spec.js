import { test, expect } from '@playwright/test';

import { runBackendCli } from '../helpers/dockerCli.js';

// Smallest valid PNG (1x1 pixel) - the backend only checks the MIME type,
// but a real image keeps the gallery thumbnails renderable.
const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

// Several images selected at once go through the real nginx + backend chain
// as one request per image (see components/ImageGallery.vue).
test('Host uploads several background images in one selection', async ({ page }) => {
  const hostUsername = `e2e-host-upload-${Date.now()}`;
  const hostPassword = 'E2e-Host-Passwort-1!';
  runBackendCli('host:create', [hostUsername, hostPassword]);

  await page.goto('/');
  await page.getByLabel('Username').fill(hostUsername);
  await page.getByLabel('Password').fill(hostPassword);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL((url) => url.pathname === '/parties');

  await page.getByLabel('Name').fill(`E2E Upload Party ${Date.now()}`);
  await page.getByLabel('Slug').fill(`e2e-upload-party-${Date.now()}`);
  await page.getByLabel('Event date').fill('2099-12-31');
  const createPartyResponse = page.waitForResponse(
    (response) => response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/parties',
  );
  await page.getByRole('button', { name: 'Create party' }).click();
  const party = await (await createPartyResponse).json();

  await page.goto(`/parties/${party.id}`);
  await expect(page.getByText('No images uploaded yet')).toBeVisible();

  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload images' }).click();
  const fileChooser = await fileChooserPromise;
  expect(fileChooser.isMultiple()).toBe(true);
  await fileChooser.setFiles(['one', 'two', 'three'].map((name) => ({
    name: `${name}.png`,
    mimeType: 'image/png',
    buffer: ONE_PIXEL_PNG,
  })));

  await expect(page.getByText('3 images uploaded.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete image' })).toHaveCount(3);
});
