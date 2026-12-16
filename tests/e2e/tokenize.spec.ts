import { expect, rows, test, urlBar } from './fixtures';

test('splits the URL into host, path segments, query parameters and fragment', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/api/v2/users?id=42&sort=asc#top`);
  const bar = urlBar(popup);

  await expect(bar).toHaveText(`${site}/api/v2/users?id=42&sort=asc#top`);
  for (const name of [
    'host: localhost',
    'path segment 1: api',
    'path segment 2: v2',
    'path segment 3: users',
    'name of parameter 1: id',
    'value of id: 42',
    'name of parameter 2: sort',
    'value of sort: asc',
    'fragment: top',
  ]) {
    await expect(bar.getByRole('button', { name, exact: true })).toBeVisible();
  }

  await expect(rows(popup, 'row-host')).toHaveCount(1);
  await expect(rows(popup, 'row-host')).toContainText('localhost');
  await expect(rows(popup, 'row-seg')).toHaveText([/api/, /v2/, /users/]);
  await expect(rows(popup, 'row-param')).toHaveText([/id\s*=\s*42/, /sort\s*=\s*asc/]);
});

test('shows a parameter without a value as a flag', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/?debug&x=1`);
  await expect(rows(popup, 'row-param').first()).toContainText('flag');
  await expect(urlBar(popup)).toHaveText(`${site}/?debug&x=1`);
});

test('splits a single-page-app route in the fragment into its own path and parameters', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/app#/users/42?tab=profile`);
  const bar = urlBar(popup);

  await expect(bar).toHaveText(`${site}/app#/users/42?tab=profile`);
  for (const name of [
    'fragment path segment 1: users',
    'fragment path segment 2: 42',
    'name of fragment parameter 1: tab',
    'value of tab: profile',
  ]) {
    await expect(bar.getByRole('button', { name, exact: true })).toBeVisible();
  }
  await expect(rows(popup, 'row-hashseg')).toHaveText([/users/, /42/]);
  await expect(rows(popup, 'row-hashparam')).toHaveText([/tab\s*=\s*profile/]);
  await expect(popup.getByText('Fragment path', { exact: true })).toBeVisible();
  await expect(popup.getByText('Fragment parameters', { exact: true })).toBeVisible();
});

test('splits a hashbang route', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/#!/inbox/7`);
  await expect(rows(popup, 'row-hashseg')).toHaveText([/inbox/, /7/]);
});

test('shows percent-escaped parts decoded', async ({ openPopup, site }) => {
  const { popup } = await openPopup(`${site}/a%20b?q=x%2By`);
  await expect(urlBar(popup)).toHaveText(`${site}/a b?q=x+y`);
});
