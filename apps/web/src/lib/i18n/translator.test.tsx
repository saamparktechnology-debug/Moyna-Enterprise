import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { LanguageEffects } from './language-effects';
import { LanguageSwitch } from './language-switch';
import { LANGUAGE_STORAGE_KEY, resetLanguageCache, setLanguage } from './language-store';
import { compileDictionary, startTranslating, translateText } from './translator';

const dictionary = compileDictionary({
  Save: 'সংরক্ষণ',
  Cancel: 'বাতিল',
  'Search items': 'আইটেম খুঁজুন',
  'Page {0} of {1}': 'পৃষ্ঠা {0} / {1}',
  'Deductions for {0} saved': '{0} এর কর্তন সংরক্ষিত হয়েছে',
  Paid: 'পরিশোধিত',
});

afterEach(() => {
  document.body.innerHTML = '';
  window.localStorage.clear();
  resetLanguageCache();
  document.documentElement.lang = 'en';
});

describe('translateText', () => {
  it('finds whole texts, ignoring how the source wrapped them', () => {
    expect(translateText(dictionary, 'Save')).toBe('সংরক্ষণ');
    expect(translateText(dictionary, '  Search\n   items ')).toBe('আইটেম খুঁজুন');
    expect(translateText(dictionary, 'Something else')).toBeUndefined();
  });

  it('carries values through, translating the ones that are known words', () => {
    expect(translateText(dictionary, 'Page 2 of 7')).toBe('পৃষ্ঠা 2 / 7');
    expect(translateText(dictionary, 'Deductions for Paid saved')).toBe(
      'পরিশোধিত এর কর্তন সংরক্ষিত হয়েছে',
    );
  });
});

describe('startTranslating', () => {
  it('translates what is on the page, what is added later, and puts the English back when stopped', async () => {
    document.body.innerHTML =
      '<button>Save</button><input placeholder="Search items"><p translate="no">Save</p><p>A customer named Cancel Kumar</p>';
    const stop = startTranslating(dictionary, document.body);

    expect(document.querySelector('button')?.textContent).toBe('সংরক্ষণ');
    expect(document.querySelector('input')?.getAttribute('placeholder')).toBe('আইটেম খুঁজুন');
    expect(document.querySelector('p[translate="no"]')?.textContent).toBe('Save');
    expect(document.body.textContent).toContain('A customer named Cancel Kumar');

    const later = document.createElement('span');
    later.textContent = 'Cancel';
    document.body.append(later);
    await Promise.resolve();
    expect(later.textContent).toBe('বাতিল');

    stop();
    expect(document.querySelector('button')?.textContent).toBe('Save');
    expect(document.querySelector('input')?.getAttribute('placeholder')).toBe('Search items');
    expect(later.textContent).toBe('Cancel');
  });

  it('keeps translating text that React changes, including text split across several nodes', async () => {
    function Pager() {
      const [page, setPage] = useState(1);
      return (
        <div>
          <p data-testid="pager">
            Page {page} of {5}
          </p>
          <button type="button" onClick={() => setPage(page + 1)}>
            Save
          </button>
        </div>
      );
    }
    render(<Pager />);
    const stop = startTranslating(dictionary, document.body);
    expect(screen.getByTestId('pager').textContent).toBe('পৃষ্ঠা 1 / 5');

    await act(async () => {
      await userEvent.click(screen.getByRole('button'));
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('pager').textContent).toBe('পৃষ্ঠা 2 / 5');

    stop();
    expect(screen.getByTestId('pager').textContent).toBe('Page 2 of 5');
  });
});

describe('the language switch', () => {
  it('offers English and বাংলা, remembers the choice, and translates the page', async () => {
    render(
      <>
        <LanguageEffects />
        <LanguageSwitch />
        <h1>Paid</h1>
      </>,
    );
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'বাংলা' }));
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('bn');
    expect(document.documentElement.lang).toBe('bn');
    expect(screen.getByRole('button', { name: 'বাংলা' })).toHaveAttribute('aria-pressed', 'true');
    // The names of the languages are never translated.
    expect(screen.getByRole('button', { name: 'English' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByRole('heading')).toHaveTextContent('Paid');
  });

  it('starts in the language that was chosen last time', () => {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'bn');
    resetLanguageCache();
    render(<LanguageSwitch />);
    expect(screen.getByRole('button', { name: 'বাংলা' })).toHaveAttribute('aria-pressed', 'true');
    act(() => setLanguage('en'));
  });
});
