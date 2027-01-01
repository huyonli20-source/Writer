import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findTextOccurrences, replaceAllOccurrences } from '../src/utils/editorHelpers';
import {
  findVietnameseOccurrences,
  foldedWithMap,
  foldVietnamese,
  hasVietnameseDiacritics,
  includesVietnamese,
} from '../src/utils/vietnameseSearch';

describe('vietnameseSearch utility', () => {
  it('detects Vietnamese diacritics including đ/Đ and NFD combining marks', () => {
    assert.equal(hasVietnameseDiacritics('chuong 1'), false);
    assert.equal(hasVietnameseDiacritics('duong tran'), false);
    assert.equal(hasVietnameseDiacritics('đường'), true);
    assert.equal(hasVietnameseDiacritics('Đêm'), true);
    assert.equal(hasVietnameseDiacritics('De\u0302m'), true);
    assert.equal(hasVietnameseDiacritics('tiếng'), true);
  });

  it('folds đ/Đ and combining accents accurately', () => {
    assert.equal(foldVietnamese('Đường trận pháp'), 'duong tran phap');
    assert.equal(foldVietnamese('Đường trận pháp', { caseSensitive: true }), 'Duong tran phap');
    assert.equal(foldVietnamese('De\u0302m nay'), 'dem nay');
  });

  it('maps folded offsets back cleanly on both NFC and NFD strings', () => {
    const nfc = 'Đêm nay';
    const mNfc = foldedWithMap(nfc);
    assert.equal(mNfc.folded, 'dem nay');
    assert.equal(nfc.slice(mNfc.startMap[0], mNfc.endMap[2]), 'Đêm');

    const nfd = 'De\u0302m nay'; // 'D', 'e', '\u0302', 'm', ...
    const mNfd = foldedWithMap(nfd);
    assert.equal(mNfd.folded, 'dem nay');
    assert.equal(nfd.slice(mNfd.startMap[0], mNfd.endMap[1]), 'De\u0302');
    assert.equal(nfd.slice(mNfd.startMap[0], mNfd.endMap[2]), 'De\u0302m');
  });

  it('applies Smart Diacritics in includesVietnamese', () => {
    assert.equal(includesVietnamese('Đường trận pháp', ''), true);
    assert.equal(includesVietnamese('Đường trận pháp', 'duong tran'), true);
    assert.equal(includesVietnamese('Đường trận pháp', 'đường'), true);
    assert.equal(includesVietnamese('duong tran phap', 'đường'), false);
    assert.equal(includesVietnamese('dương trận pháp', 'đường'), false);
    assert.equal(includesVietnamese('Chương 12: Khởi đầu', 'chuong 12'), true);
    assert.equal(includesVietnamese('De\u0302m khuya', 'dem khuya'), true);
    assert.equal(includesVietnamese('De\u0302m khuya', 'đêm'), false);
  });

  it('findVietnameseOccurrences highlights exact original spans without offset drift', () => {
    const text = 'Bước vào Đường trận pháp rồi mở De\u0302m huyền bí.';
    const hits1 = findVietnameseOccurrences(text, 'duong tran', { accentInsensitive: true });
    assert.equal(hits1.length, 1);
    assert.equal(text.slice(hits1[0].start, hits1[0].end), 'Đường trận');

    const hits2 = findVietnameseOccurrences(text, 'dem', { accentInsensitive: true });
    assert.equal(hits2.length, 1);
    assert.equal(text.slice(hits2[0].start, hits2[0].end), 'De\u0302m');

    // Smart diacritics: accented query requires matching accents
    const hits3 = findVietnameseOccurrences(text, 'đêm', { accentInsensitive: true });
    assert.equal(hits3.length, 0);

    // Accented query still finds NFD equivalent of the exact same accented text
    const hits4 = findVietnameseOccurrences(text, 'dêm', { accentInsensitive: true });
    assert.equal(hits4.length, 1);
    assert.equal(text.slice(hits4[0].start, hits4[0].end), 'De\u0302m');
  });

  it('preserves default verbatim behavior in findTextOccurrences and replaceAllOccurrences', () => {
    const text = 'Đường trận pháp và duong tran phap.';
    const defaultHits = findTextOccurrences(text, 'duong tran');
    assert.equal(defaultHits.length, 1);
    assert.equal(text.slice(defaultHits[0].start, defaultHits[0].end), 'duong tran');

    const foldedHits = findTextOccurrences(text, 'duong tran', { accentInsensitive: true });
    assert.equal(foldedHits.length, 2);
    assert.equal(text.slice(foldedHits[0].start, foldedHits[0].end), 'Đường trận');
    assert.equal(text.slice(foldedHits[1].start, foldedHits[1].end), 'duong tran');

    const replaced = replaceAllOccurrences(text, 'duong tran', 'Trận đồ', {
      accentInsensitive: true,
    });
    assert.equal(replaced.count, 2);
    assert.equal(replaced.text, 'Trận đồ pháp và Trận đồ phap.');

    // Self-containing replacement must never loop
    const safeSelf = replaceAllOccurrences('An bước đi.', 'an', 'An Nhiên', {
      accentInsensitive: true,
    });
    assert.equal(safeSelf.count, 1);
    assert.equal(safeSelf.text, 'An Nhiên bước đi.');
  });
});
