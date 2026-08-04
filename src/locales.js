import { getCurrentLocale, addLocaleData } from '../../../../../scripts/i18n.js';

let tutorialTranslations = null;
let currentLocale = null;
let uiTranslationsLoaded = false;

function localeVariants(locale) {
    const language = locale.split('-')[0];
    return [...new Set([locale, language, `${language}-${language}`])];
}

async function fetchLocale(locale) {
    for (const variant of localeVariants(locale)) {
        try {
            const response = await fetch(`/scripts/extensions/third-party/timeline-memory/locales/${variant}.json`);
            if (response.ok) {
                return { variant, translations: await response.json() };
            }
        } catch {
            // Try the next locale variant.
        }
    }
    return null;
}

export async function loadTutorialTranslations() {
    const locale = getCurrentLocale() || 'en';
    if (tutorialTranslations && currentLocale === locale) return tutorialTranslations;

    currentLocale = locale;
    const result = await fetchLocale(locale);
    if (!result) {
        tutorialTranslations = null;
        console.log(`[Timeline Memory] No translations found for locale: ${locale}; using English defaults.`);
        return null;
    }

    tutorialTranslations = result.translations;
    console.log(`[Timeline Memory] Loaded translations for locale: ${result.variant}`);
    return tutorialTranslations;
}

export async function loadUITranslations() {
    if (uiTranslationsLoaded) return;

    const locale = getCurrentLocale() || 'en';
    if (locale === 'en' || locale.startsWith('en-')) {
        uiTranslationsLoaded = true;
        return;
    }

    const result = await fetchLocale(locale);
    if (result) {
        addLocaleData(locale, result.translations);
        console.log(`[Timeline Memory] Registered UI translations for locale: ${result.variant}`);
    } else {
        console.log(`[Timeline Memory] No UI translations found for locale: ${locale}`);
    }

    uiTranslationsLoaded = true;
}

export function getTutorialText(key, fallback) {
    return tutorialTranslations?.[key] ?? fallback;
}

/**
 * Return localized loading-screen facts when translations are available.
 * @param {string[]} englishFacts English fallback facts.
 * @returns {string[]} Localized facts or the original fallback list.
 */
export function getLocalizedFunFacts(englishFacts) {
    if (!tutorialTranslations) return englishFacts;
    return englishFacts.map((fact, index) => tutorialTranslations[`fun_fact_${index + 1}`] || fact);
}
