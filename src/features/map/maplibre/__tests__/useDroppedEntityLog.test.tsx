import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, Mock, vi } from 'vitest';

import LoadingStage from '@features/data/context/LoadingStage';
import { useDataContext } from '@features/data/context/useDataContext';
import DrawableData from '@features/map/DrawableData';
import useDroppedEntityLog from '@features/map/maplibre/debug/useDroppedEntityLog';
import usePageParams from '@features/params/usePageParams';

import { EntityType } from '@entities/types/EntityTypes';

import { createMockUsePageParams } from '@tests/MockPageParams.test';

import { makeLanguage, makeLocale, makeTerritory } from './mapTestEntities';

vi.mock('@features/params/usePageParams', () => ({ default: vi.fn() }));
vi.mock('@features/data/context/useDataContext', () => ({ useDataContext: vi.fn() }));

const placed = { latitude: 10, longitude: 20 };
const unplacedLanguages = ['a', 'b', 'c', 'd', 'e', 'f'].map((code) => makeLanguage(code));

function renderLog(drawableEntities: DrawableData[], shapeIds?: Set<string>) {
  return renderHook(
    (props) =>
      useDroppedEntityLog('main', {
        entities: props.drawableEntities,
        drawableEntities: props.drawableEntities,
        shapeIds: props.shapeIds,
      }),
    { initialProps: { drawableEntities, shapeIds } },
  );
}

describe('useDroppedEntityLog', () => {
  let debug: Mock;

  beforeEach(() => {
    debug = vi.spyOn(console, 'debug').mockImplementation(() => {}) as unknown as Mock;
    (usePageParams as Mock).mockReturnValue(
      createMockUsePageParams({ entType: EntityType.Language }),
    );
    (useDataContext as Mock).mockReturnValue({ loadingStage: LoadingStage.AlgorithmsFinished });
  });

  afterEach(() => debug.mockRestore());

  it('logs a count and the first few IDs, not a line per entity', () => {
    renderLog(unplacedLanguages);
    expect(debug).toHaveBeenCalledTimes(1);
    expect(debug).toHaveBeenCalledWith(
      '[map]',
      'main',
      'no coordinates, so no dot (6):',
      'a, b, c, d, e, …',
    );
  });

  it('shows every ID when there are only a few', () => {
    renderLog(unplacedLanguages.slice(0, 5));
    expect(debug).toHaveBeenCalledWith(
      '[map]',
      'main',
      'no coordinates, so no dot (5):',
      'a, b, c, d, e',
    );
  });

  it('logs nothing when nothing is left off', () => {
    renderLog([makeLanguage('fra', placed)]);
    expect(debug).not.toHaveBeenCalled();
  });

  it("doesn't log the same data twice", () => {
    const { rerender } = renderLog(unplacedLanguages);
    rerender({ drawableEntities: [...unplacedLanguages], shapeIds: undefined });
    expect(debug).toHaveBeenCalledTimes(1);
  });

  it('logs again when what is left off changes', () => {
    const { rerender } = renderLog(unplacedLanguages);
    rerender({ drawableEntities: unplacedLanguages.slice(0, 2), shapeIds: undefined });
    expect(debug).toHaveBeenLastCalledWith(
      '[map]',
      'main',
      'no coordinates, so no dot (2):',
      'a, b',
    );
  });

  it('logs again when different entities are left off, even as many', () => {
    const { rerender } = renderLog(unplacedLanguages.slice(0, 2));
    rerender({ drawableEntities: unplacedLanguages.slice(2, 4), shapeIds: undefined });
    expect(debug).toHaveBeenLastCalledWith(
      '[map]',
      'main',
      'no coordinates, so no dot (2):',
      'c, d',
    );
  });

  // Re-sorting the results reorders the same entities, which isn't new information.
  it("doesn't log again when only the order changes", () => {
    const { rerender } = renderLog(unplacedLanguages);
    rerender({ drawableEntities: [...unplacedLanguages].reverse(), shapeIds: undefined });
    expect(debug).toHaveBeenCalledTimes(1);
  });

  it('logs a reason again when it comes back after clearing', () => {
    const { rerender } = renderLog(unplacedLanguages);
    rerender({ drawableEntities: [makeLanguage('fra', placed)], shapeIds: undefined });
    rerender({ drawableEntities: unplacedLanguages, shapeIds: undefined });
    expect(debug).toHaveBeenCalledTimes(2);
  });

  it('adds the shape line once the shapes load, without repeating the others', () => {
    (usePageParams as Mock).mockReturnValue(
      createMockUsePageParams({ entType: EntityType.Territory }),
    );
    const territories = [makeTerritory('GI', placed), makeTerritory('XX')];
    const { rerender } = renderLog(territories);
    rerender({ drawableEntities: territories, shapeIds: new Set<string>() });
    expect(debug.mock.calls.map((call) => call[2])).toEqual([
      'no coordinates, so no dot (1):',
      'territory with no country shape (2):',
    ]);
  });

  // Coordinates arrive with the supplemental data, so before then everything looks unplaced.
  it('waits for the coordinates to load', () => {
    (useDataContext as Mock).mockReturnValue({ loadingStage: LoadingStage.HasCoreData });
    renderLog(unplacedLanguages);
    expect(debug).not.toHaveBeenCalled();
  });

  it('includes locales with no territory', () => {
    (usePageParams as Mock).mockReturnValue(
      createMockUsePageParams({ entType: EntityType.Locale }),
    );
    renderHook(() =>
      useDroppedEntityLog('details', { entities: [makeLocale('fra_XX')], drawableEntities: [] }),
    );
    expect(debug).toHaveBeenCalledWith(
      '[map]',
      'details',
      'locale with no territory (1):',
      'fra_XX',
    );
  });
});
