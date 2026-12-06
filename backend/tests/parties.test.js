import { beforeEach, afterAll, afterEach, describe, expect, it } from 'vitest';
import { resetDb, closeDb, insertParty } from './helpers/db.js';
import { createAndLoginHost } from './helpers/auth.js';

const ORIGINAL_MODE = process.env.MODE;

beforeEach(async () => {
  await resetDb();
});

afterEach(() => {
  process.env.MODE = ORIGINAL_MODE;
});

afterAll(async () => {
  await closeDb();
});

describe('POST /api/parties', () => {
  it('creates a party with the required fields, defaulting the labels', async () => {
    const { agent } = await createAndLoginHost();

    const response = await agent.post('/api/parties').send({
      name: 'Summer Rooftop Party',
      slug: 'summer-rooftop',
      event_date: '2099-06-01',
    });

    expect(response.status).toBe(201);
    expect(response.body.name).toBe('Summer Rooftop Party');
    expect(response.body.slug).toBe('summer-rooftop');
    expect(response.body.accept_label).toBe('Accept');
    expect(response.body.decline_label).toBe('Decline');
  });

  it('accepts custom labels', async () => {
    const { agent } = await createAndLoginHost();

    const response = await agent.post('/api/parties').send({
      name: 'Wedding',
      slug: 'wedding',
      event_date: '2099-06-01',
      accept_label: "We'll be there",
      decline_label: 'Sadly not',
    });

    expect(response.status).toBe(201);
    expect(response.body.accept_label).toBe("We'll be there");
  });

  it('stores the optional party-wide info text, null when omitted', async () => {
    const { agent } = await createAndLoginHost();

    const withInfo = await agent.post('/api/parties').send({
      name: 'Wedding',
      slug: 'wedding-info',
      event_date: '2099-06-01',
      info_text: 'Ceremony at 2 pm\nDinner at 6 pm',
    });
    const withoutInfo = await agent.post('/api/parties').send({
      name: 'BBQ',
      slug: 'bbq-no-info',
      event_date: '2099-06-01',
    });

    expect(withInfo.status).toBe(201);
    expect(withInfo.body.info_text).toBe('Ceremony at 2 pm\nDinner at 6 pm');
    expect(withoutInfo.body.info_text).toBeNull();
  });

  it('stores the optional salutation trimmed, null when omitted or blank', async () => {
    const { agent } = await createAndLoginHost();

    const withSalutation = await agent.post('/api/parties').send({
      name: 'Wedding',
      slug: 'wedding-salutation',
      event_date: '2099-06-01',
      salutation: '  Moin ',
    });
    const blank = await agent.post('/api/parties').send({
      name: 'BBQ',
      slug: 'bbq-blank-salutation',
      event_date: '2099-06-01',
      salutation: '   ',
    });
    const omitted = await agent.post('/api/parties').send({
      name: 'Picnic',
      slug: 'picnic-no-salutation',
      event_date: '2099-06-01',
    });

    expect(withSalutation.status).toBe(201);
    expect(withSalutation.body.salutation).toBe('Moin');
    expect(blank.body.salutation).toBeNull();
    expect(omitted.body.salutation).toBeNull();
  });

  it('rejects a missing name', async () => {
    const { agent } = await createAndLoginHost();

    const response = await agent
      .post('/api/parties')
      .send({ slug: 'no-name', event_date: '2099-06-01' });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('invalid_party');
  });

  it('rejects an invalid slug', async () => {
    const { agent } = await createAndLoginHost();

    const response = await agent
      .post('/api/parties')
      .send({ name: 'Party', slug: 'Not A Slug!', event_date: '2099-06-01' });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('invalid_party');
  });

  it('rejects an invalid event_date', async () => {
    const { agent } = await createAndLoginHost();

    const response = await agent
      .post('/api/parties')
      .send({ name: 'Party', slug: 'party', event_date: 'not-a-date' });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('invalid_party');
  });

  it('rejects a duplicate slug', async () => {
    const { agent } = await createAndLoginHost();
    await insertParty({ slug: 'taken-slug' });

    const response = await agent
      .post('/api/parties')
      .send({ name: 'Party', slug: 'taken-slug', event_date: '2099-06-01' });

    expect(response.status).toBe(409);
    expect(response.body.error).toBe('slug_taken');
  });

  it('is blocked with 403 in demo mode', async () => {
    const { agent } = await createAndLoginHost();
    process.env.MODE = 'demo';

    const response = await agent
      .post('/api/parties')
      .send({ name: 'Party', slug: 'party', event_date: '2099-06-01' });

    expect(response.status).toBe(403);
    expect(response.body.error).toBe('demo_mode_disabled');
  });
});

describe('GET /api/parties', () => {
  it('lists all parties', async () => {
    const { agent } = await createAndLoginHost();
    await insertParty({ name: 'A', slug: 'a' });
    await insertParty({ name: 'B', slug: 'b' });

    const response = await agent.get('/api/parties');

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(2);
  });
});

describe('GET /api/parties/:id', () => {
  it('keeps the salutation when omitted, but clears it when sent empty', async () => {
    const { agent } = await createAndLoginHost();
    const party = await insertParty({ slug: 'salutation-party', salutation: 'Moin' });
    const base = { name: 'Name', slug: 'salutation-party', event_date: '2099-07-01' };

    const omitted = await agent.put(`/api/parties/${party.id}`).send(base);
    expect(omitted.body.salutation).toBe('Moin');

    const updated = await agent.put(`/api/parties/${party.id}`).send({ ...base, salutation: 'Servus' });
    expect(updated.body.salutation).toBe('Servus');

    const cleared = await agent.put(`/api/parties/${party.id}`).send({ ...base, salutation: '' });
    expect(cleared.body.salutation).toBeNull();
  });

  it('returns 404 for an unknown party', async () => {
    const { agent } = await createAndLoginHost();

    const response = await agent.get('/api/parties/00000000-0000-0000-0000-000000000000');

    expect(response.status).toBe(404);
  });
});

describe('GET /api/parties/:id/preview', () => {
  it('returns a guest-facing preview payload with a placeholder guest name', async () => {
    const { agent } = await createAndLoginHost();
    const party = await insertParty({
      name: 'Summer Party',
      accept_label: "We'll be there",
    });

    const response = await agent.get(`/api/parties/${party.id}/preview`);

    expect(response.status).toBe(200);
    expect(response.body.guest_name).toBe('Guest Name');
    expect(response.body.status).toBe('pending');
    expect(response.body.expired).toBe(false);
    expect(response.body.party.id).toBe(party.id);
    expect(response.body.party.name).toBe('Summer Party');
    expect(response.body.party.accept_label).toBe("We'll be there");
  });

  it('includes the party-wide info text', async () => {
    const { agent } = await createAndLoginHost();
    const party = await insertParty({ info_text: 'Doors open at 7 pm' });

    const response = await agent.get(`/api/parties/${party.id}/preview`);

    expect(response.body.party.info_text).toBe('Doors open at 7 pm');
  });

  it('includes the party-wide salutation', async () => {
    const { agent } = await createAndLoginHost();
    const party = await insertParty({ salutation: 'Moin' });

    const response = await agent.get(`/api/parties/${party.id}/preview`);

    expect(response.body.party.salutation).toBe('Moin');
  });

  it('flags a past event as expired', async () => {
    const { agent } = await createAndLoginHost();
    const party = await insertParty({ event_date: '2000-01-01' });

    const response = await agent.get(`/api/parties/${party.id}/preview`);

    expect(response.status).toBe(200);
    expect(response.body.expired).toBe(true);
  });

  it('returns 404 for an unknown party', async () => {
    const { agent } = await createAndLoginHost();

    const response = await agent.get('/api/parties/00000000-0000-0000-0000-000000000000/preview');

    expect(response.status).toBe(404);
  });
});

describe('PUT /api/parties/:id', () => {
  it('updates a party', async () => {
    const { agent } = await createAndLoginHost();
    const party = await insertParty({ name: 'Old Name', slug: 'old-slug' });

    const response = await agent.put(`/api/parties/${party.id}`).send({
      name: 'New Name',
      slug: 'new-slug',
      event_date: '2099-07-01',
    });

    expect(response.status).toBe(200);
    expect(response.body.name).toBe('New Name');
    expect(response.body.slug).toBe('new-slug');
    // Omitted labels keep their existing values instead of being wiped.
    expect(response.body.accept_label).toBe('Accept');
  });

  it('keeps info_text when omitted, but clears it when sent empty', async () => {
    const { agent } = await createAndLoginHost();
    const party = await insertParty({ slug: 'info-party', info_text: 'Bring snacks' });
    const base = { name: 'Name', slug: 'info-party', event_date: '2099-07-01' };

    const omitted = await agent.put(`/api/parties/${party.id}`).send(base);
    expect(omitted.body.info_text).toBe('Bring snacks');

    const updated = await agent.put(`/api/parties/${party.id}`).send({ ...base, info_text: 'Bring drinks' });
    expect(updated.body.info_text).toBe('Bring drinks');

    const cleared = await agent.put(`/api/parties/${party.id}`).send({ ...base, info_text: '   ' });
    expect(cleared.body.info_text).toBeNull();
  });

  it('returns 404 for an unknown party', async () => {
    const { agent } = await createAndLoginHost();

    const response = await agent
      .put('/api/parties/00000000-0000-0000-0000-000000000000')
      .send({ name: 'Name', slug: 'slug', event_date: '2099-07-01' });

    expect(response.status).toBe(404);
  });
});

describe('DELETE /api/parties/:id', () => {
  it('deletes a party', async () => {
    const { agent } = await createAndLoginHost();
    const party = await insertParty();

    const response = await agent.delete(`/api/parties/${party.id}`);

    expect(response.status).toBe(204);

    const getResponse = await agent.get(`/api/parties/${party.id}`);
    expect(getResponse.status).toBe(404);
  });

  it('returns 404 for an unknown party', async () => {
    const { agent } = await createAndLoginHost();

    const response = await agent.delete('/api/parties/00000000-0000-0000-0000-000000000000');

    expect(response.status).toBe(404);
  });

  it('is blocked with 403 in demo mode', async () => {
    const { agent } = await createAndLoginHost();
    const party = await insertParty();
    process.env.MODE = 'demo';

    const response = await agent.delete(`/api/parties/${party.id}`);

    expect(response.status).toBe(403);
  });
});
