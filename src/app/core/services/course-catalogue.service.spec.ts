import { TestBed } from '@angular/core/testing';

import type { Catalogue } from '@shared/catalogue';

import { SEED_CATEGORIES, SEED_COURSES, SEED_LADDERS } from '../data/career-paths.data';
import { ApiError } from './api-client';
import { CatalogueApiService } from './catalogue-api.service';
import { CourseCatalogueService } from './course-catalogue.service';

/** A catalogue whose first path is renamed, to tell copies apart. */
const named = (name: string, version: number): Catalogue => ({
  categories: SEED_CATEGORIES,
  courses: SEED_COURSES,
  paths: SEED_LADDERS.map((p, i) => (i === 0 ? { ...p, name, version } : { ...p, version: 1 })),
});

describe('CourseCatalogueService', () => {
  let api: { get: ReturnType<typeof vi.fn>; saveLadder: ReturnType<typeof vi.fn> };
  let catalogue: CourseCatalogueService;

  beforeEach(() => {
    api = { get: vi.fn(), saveLadder: vi.fn() };
    TestBed.configureTestingModule({
      providers: [{ provide: CatalogueApiService, useValue: api }],
    });
    catalogue = TestBed.inject(CourseCatalogueService);
  });

  // Until the API answers, only the built-in defaults are shown. A save built on them would
  // overwrite every change admins have made to that path.
  it('refuses admin changes until the catalogue has loaded', async () => {
    api.get.mockRejectedValue(new Error('429'));
    await catalogue.load();

    const error = await catalogue.saveLadder(SEED_LADDERS[0]);
    expect(error).toMatch(/load/i);
    expect(api.saveLadder).not.toHaveBeenCalled();

    api.get.mockResolvedValue(named('Loaded', 1));
    await catalogue.load();
    api.saveLadder.mockResolvedValue(named('Saved', 2));
    expect(await catalogue.saveLadder(catalogue.ladders()[0])).toBeNull();
  });

  // A focus reload sent before a save can answer after it, with the ladder as it was.
  it('keeps a save when an older reload answers after it', async () => {
    api.get.mockResolvedValue(named('Loaded', 1));
    await catalogue.load();

    let slow!: (c: Catalogue) => void;
    api.get.mockReturnValue(new Promise<Catalogue>((r) => (slow = r)));
    const reloading = catalogue.load();
    api.saveLadder.mockResolvedValue(named('Saved', 2));
    await catalogue.saveLadder(catalogue.ladders()[0]);
    slow(named('Loaded', 1));
    await reloading;

    expect(catalogue.ladders()[0].name).toBe('Saved');
  });

  // Someone else saved the path first: the next edit must start from their version.
  it('reloads after a save is refused as out of date', async () => {
    api.get.mockResolvedValue(named('Loaded', 1));
    await catalogue.load();
    api.saveLadder.mockRejectedValue(new ApiError('Someone changed this path.', 409));
    api.get.mockResolvedValue(named('Theirs', 2));

    expect(await catalogue.saveLadder(catalogue.ladders()[0])).toMatch(/changed/);
    await vi.waitFor(() => expect(catalogue.ladders()[0].name).toBe('Theirs'));
  });
});
