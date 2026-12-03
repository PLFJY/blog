(function () {
  'use strict';

  const LANGUAGES = [
    { code: '', label: '简体中文 / Original' },
    { code: 'en', label: 'English' },
    { code: 'ja', label: '日本語' },
    { code: 'zh-TW', label: '繁體中文' },
    { code: 'ko', label: '한국어' },
    { code: 'fr', label: 'Français' },
    { code: 'de', label: 'Deutsch' },
    { code: 'es', label: 'Español' },
    { code: 'ru', label: 'Русский' },
  ];

  const PAGE_LANGUAGE = 'zh-CN';
  const STORAGE_KEY = 'plfjy-i18n-lang';
  const LANGUAGE_PROMPT_KEY = 'plfjy-i18n-language-prompt-dismissed';
  const LANGUAGE_PROMPT_CHECKED_FLAG = '__PLFJY_I18N_LANGUAGE_PROMPT_CHECKED__';
  const SWITCHER_ID = 'plfjy-i18n-switcher';
  const ATTRIBUTION_ID = 'plfjy-i18n-attribution';
  const SELECT_ID = 'plfjy-i18n-select';
  const GOOGLE_ELEMENT_ID = 'google_translate_element';
  const GOOGLE_SCRIPT_ID = 'plfjy-google-translate-element-script';
  const LANGUAGE_PROMPT_ID = 'plfjy-i18n-language-prompt';
  const BRAND_TRANSLATIONS = {
    default: 'Zero PLFJY',
    ja: 'ゼロ風PLFJY',
  };
  const ATTRIBUTION_LABELS = {
    default: '由 Google 翻译',
    en: 'Translated by Google',
    ja: 'Google 翻訳',
    'zh-TW': '由 Google 翻譯',
    ko: 'Google 번역',
    fr: 'Traduit par Google',
    de: 'Übersetzt von Google',
    es: 'Traducido por Google',
    ru: 'Переведено Google',
  };
  const ORIGINAL_SITE_TITLE = '零风PLFJYのBlog';
  const INCLUDED_LANGUAGES = LANGUAGES.map((lang) => lang.code)
    .filter(Boolean)
    .join(',');

  let googleScriptLoading = false;
  let googleElementInitialized = false;
  let observer = null;
  let bodyClassObserver = null;
  let mountTimer = null;
  let restoreTimer = null;
  let cleanupTimer = null;
  let spinnerTimer = null;
  let spinnerCleanupInterval = null;
  let textFixTimer = null;
  let languagePromptTimer = null;

  function getSavedLanguage() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function saveLanguage(lang) {
    try {
      if (lang) {
        window.localStorage.setItem(STORAGE_KEY, lang);
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch (_) {}
  }

  function isSupportedLanguage(lang) {
    return LANGUAGES.some((item) => item.code === lang);
  }

  function getLanguage(lang) {
    return LANGUAGES.find((item) => item.code === lang) || null;
  }

  // null means unsupported; an empty string means the original Chinese page.
  function mapLocaleToLanguageCode(locale) {
    const parts = String(locale || '').trim().toLowerCase().replace(/_/g, '-').split('-');
    const base = parts[0];

    if (base === 'zh') {
      // Explicit script takes precedence over the regional convention.
      if (parts[1] === 'hant') return 'zh-TW';
      if (parts[1] === 'hans') return '';
      return ['tw', 'hk', 'mo'].includes(parts[1]) ? 'zh-TW' : '';
    }

    return base && isSupportedLanguage(base) ? base : null;
  }

  function getPreferredLanguageCode() {
    const navigator = window.navigator;
    const locales = navigator.languages && navigator.languages.length
      ? navigator.languages
      : [navigator.language];

    for (const locale of locales) {
      const code = mapLocaleToLanguageCode(locale);
      if (code !== null) return code;
    }

    return null;
  }

  function hasDismissedLanguagePrompt() {
    try {
      return Boolean(window.localStorage.getItem(LANGUAGE_PROMPT_KEY));
    } catch (_) {
      return false;
    }
  }

  function dismissLanguagePrompt(remember) {
    if (!remember) return;

    try {
      window.localStorage.setItem(LANGUAGE_PROMPT_KEY, '1');
    } catch (_) {}
  }

  function ensureGoogleElement() {
    let element = document.getElementById(GOOGLE_ELEMENT_ID);

    if (!element) {
      element = document.createElement('div');
      element.id = GOOGLE_ELEMENT_ID;
      element.setAttribute('translate', 'no');
      document.body.appendChild(element);
    }

    return element;
  }

  function markTypewriterAsNoTranslate() {
    document.querySelectorAll('#subtitle, #subtitle + .typed-cursor').forEach(function (element) {
      markNoTranslate(element);
    });

    const subtitle = document.getElementById('subtitle');
    const subtitleWrapper = subtitle && subtitle.closest('p');

    if (subtitleWrapper) {
      markNoTranslate(subtitleWrapper);
    }
  }

  function markCodeBlocksAsNoTranslate() {
    document
      .querySelectorAll(
        'pre, code, kbd, samp, figure.highlight, .highlight, .code, .gutter, .code-area, .markdown-body .highlight',
      )
      .forEach(markNoTranslate);
  }

  function isTranslationActive() {
    return Boolean(getSavedLanguage());
  }

  function getBrandTranslation() {
    return BRAND_TRANSLATIONS[getSavedLanguage()] || BRAND_TRANSLATIONS.default;
  }

  function getLocalizedSiteTitle() {
    if (!isTranslationActive()) return ORIGINAL_SITE_TITLE;

    if (getSavedLanguage() === 'ja') {
      return getBrandTranslation() + 'のblog';
    }

    return getBrandTranslation() + "'s blog";
  }

  function markNoTranslate(element) {
    if (!element) return;

    if (element.getAttribute('translate') !== 'no') {
      element.setAttribute('translate', 'no');
    }

    element.classList.add('notranslate', 'plfjy-i18n-no-translate');
  }

  function createAttribution() {
    const element = document.createElement('div');
    element.id = ATTRIBUTION_ID;
    element.className = 'plfjy-i18n-attribution';
    element.setAttribute('translate', 'no');
    element.classList.add('notranslate', 'plfjy-i18n-no-translate');

    const icon = document.createElement('i');
    icon.className = 'fa-brands fa-google plfjy-i18n-attribution-icon';
    icon.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.className = 'plfjy-i18n-attribution-text';
    text.textContent = '由 Google 翻译';

    element.appendChild(icon);
    element.appendChild(text);

    return element;
  }

  function getAttribution() {
    return document.getElementById(ATTRIBUTION_ID) || createAttribution();
  }

  function getAttributionLabel() {
    return ATTRIBUTION_LABELS[getSavedLanguage()] || ATTRIBUTION_LABELS.default;
  }

  function syncAttribution() {
    if (!document.body) return;

    const element = getAttribution();
    const text = element.querySelector('.plfjy-i18n-attribution-text');

    if (element.parentElement !== document.body) {
      document.body.appendChild(element);
    }

    if (text && text.textContent !== getAttributionLabel()) {
      text.textContent = getAttributionLabel();
    }

    element.classList.toggle('plfjy-i18n-attribution-active', isTranslationActive());
  }

  function syncLockedBrandTitles() {
    const translationActive = isTranslationActive();
    const title = getLocalizedSiteTitle();

    document.querySelectorAll('.logo-title').forEach(function (logoTitle) {
      const element = logoTitle.querySelector('h1') || logoTitle;

      markNoTranslate(element);

      if (!translationActive) return;

      if (element.textContent !== title) {
        element.textContent = title;
      }
    });

    document.querySelectorAll('.home-banner-container .description').forEach(function (element) {
      markNoTranslate(element);

      if (!translationActive) return;

      const subtitleWrapper = element.querySelector(':scope > p') || element.querySelector('p');
      const titleNodes = Array.from(element.childNodes).filter(function (node) {
        return node !== subtitleWrapper;
      });
      const isStable =
        titleNodes.length === 1 &&
        titleNodes[0].nodeType === Node.TEXT_NODE &&
        titleNodes[0].nodeValue === title &&
        (!subtitleWrapper || titleNodes[0].nextSibling === subtitleWrapper);

      if (isStable) return;

      Array.from(element.childNodes).forEach(function (node) {
        if (node !== subtitleWrapper) {
          node.parentNode.removeChild(node);
        }
      });

      if (!element.firstChild || element.firstChild !== subtitleWrapper) {
        element.insertBefore(document.createTextNode(title), subtitleWrapper || null);
      } else {
        element.insertBefore(document.createTextNode(title), subtitleWrapper);
      }
    });
  }

  function getTranslatedTextReplacements() {
    const savedLanguage = getSavedLanguage();
    const brand = getBrandTranslation();
    const blog = 'blog';
    const siteTitle = getLocalizedSiteTitle();
    const replacements = [
      { from: /Zero\s+PLFJY's\s+Blog/g, to: siteTitle },
      { from: /Zero\s+PLFJY\s+Blog/g, to: siteTitle },
      { from: /Zero\s+PLFJY\s*の\s*(?:小站|Blog|ブログ)/g, to: siteTitle },
      { from: /ゼロ風\s*PLFJY\s*の\s*(?:小站|Blog|ブログ)/g, to: siteTitle },
      { from: /零风\s*PLFJY\s*の\s*(?:小站|Blog|ブログ)/g, to: siteTitle },
      { from: /Zero\s+PLFJY/g, to: brand },
      { from: /ゼロ風\s*PLFJY/g, to: brand },
      { from: /零风\s*PLFJY/g, to: brand },
      { from: /の\s*小站/g, to: ' ' + blog },
      { from: /の\s*Blog/g, to: ' ' + blog },
      { from: /小站/g, to: blog },
    ];

    if (savedLanguage === 'ja') {
      replacements.unshift(
        { from: /ゼロ\s*[風风]\s*PLFJY\s*の\s*(?:小站|Blog|ブログ)/g, to: siteTitle },
        { from: /ゼロ\s*[風风]\s*PLFJY\s*(?:Blog|ブログ|小站)/g, to: siteTitle },
        { from: /ゼロ\s*[風风]\s*PLFJY/g, to: brand },
        { from: /ゼロ\s*PLFJY\s*の\s*(?:小站|Blog|ブログ)/g, to: siteTitle },
        { from: /ゼロ\s*PLFJY\s*(?:ブログ|Blog|小站)/g, to: siteTitle },
        { from: /ゼロ\s*PLFJY/g, to: brand },
      );
      replacements.push({ from: /ゼロ風PLFJYBlog/g, to: siteTitle });
      replacements.push({ from: /ブログ/g, to: blog });
    }

    return replacements;
  }

  function fixTranslatedText(root) {
    syncLockedBrandTitles();

    if (!isTranslationActive()) return;

    const scope = root || document.body;
    const replacements = getTranslatedTextReplacements();

    if (!scope) return;

    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        const parent = node.parentElement;

        if (
          !parent ||
          parent.closest(
            'script, style, textarea, input, select, option, code, pre, .notranslate, .plfjy-i18n-no-translate, #' +
              SWITCHER_ID,
          )
        ) {
          return NodeFilter.FILTER_REJECT;
        }

        return replacements.some((term) => {
          term.from.lastIndex = 0;
          return term.from.test(node.nodeValue);
        })
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      },
    });
    const nodes = [];

    while (walker.nextNode()) {
      nodes.push(walker.currentNode);
    }

    nodes.forEach(function (node) {
      let text = node.nodeValue;

      replacements.forEach(function (term) {
        term.from.lastIndex = 0;
        text = text.replace(term.from, term.to);
      });

      if (text !== node.nodeValue) {
        node.nodeValue = text;
      }
    });
  }

  function scheduleTranslatedTextFix() {
    if (!isTranslationActive()) return;

    [200, 800, 1800, 3500, 6000].forEach(function (delay) {
      window.setTimeout(function () {
        fixTranslatedText();
      }, delay);
    });
  }

  function debounceTranslatedTextFix() {
    if (!isTranslationActive()) return;

    window.clearTimeout(textFixTimer);
    textFixTimer = window.setTimeout(fixTranslatedText, 120);
  }

  function createSwitcher() {
    const switcher = document.createElement('div');
    const label = document.createElement('label');
    const select = document.createElement('select');
    const savedLanguage = getSavedLanguage();

    switcher.id = SWITCHER_ID;
    switcher.className = 'plfjy-i18n-switcher';
    switcher.setAttribute('translate', 'no');

    label.className = 'plfjy-i18n-label';
    label.setAttribute('for', SELECT_ID);
    label.innerHTML = '<i class="fa-solid fa-language"></i>';

    select.id = SELECT_ID;
    select.className = 'plfjy-i18n-select';
    select.setAttribute('aria-label', 'Select language');
    select.setAttribute('translate', 'no');

    LANGUAGES.forEach((lang) => {
      const option = document.createElement('option');
      option.value = lang.code;
      option.textContent = lang.label;
      option.dataset.label = lang.label;
      select.appendChild(option);
    });

    select.value = isSupportedLanguage(savedLanguage) ? savedLanguage : '';
    select.addEventListener('pointerdown', function () {
      updateOptionLabels(select);
    });
    select.addEventListener('focus', function () {
      updateOptionLabels(select);
    });
    select.addEventListener('blur', function () {
      window.setTimeout(mountSwitcher, 100);
    });
    select.addEventListener('change', function () {
      changeLanguage(select.value);
      window.setTimeout(mountSwitcher, 0);
    });

    switcher.appendChild(label);
    switcher.appendChild(select);

    return switcher;
  }

  function getSwitcher() {
    const existing = document.getElementById(SWITCHER_ID);
    return existing || createSwitcher();
  }

  function getDesktopTarget() {
    return (
      document.querySelector('.navbar-container .navbar-content .right .desktop') ||
      document.querySelector('.navbar-content .right .desktop')
    );
  }

  function getDrawerTarget() {
    return document.querySelector('.navbar-drawer .drawer-navbar-list') || document.querySelector('.navbar-drawer');
  }

  function getSideToolsTarget() {
    return document.querySelector('.right-side-tools-container .visible-tools-list');
  }

  function shouldUseDrawer() {
    return (
      document.body.classList.contains('navbar-drawer-show') ||
      (window.matchMedia && window.matchMedia('(max-width: 768px)').matches)
    );
  }

  function updateOptionLabels(select) {
    if (!select) return;

    Array.from(select.options).forEach(function (option) {
      option.textContent = option.dataset.label;
    });
  }

  function mountSwitcher() {
    if (!document.body) return;

    markTypewriterAsNoTranslate();
    markCodeBlocksAsNoTranslate();
    syncLockedBrandTitles();
    ensureGoogleElement();

    const switcher = getSwitcher();
    const drawerTarget = getDrawerTarget();
    const sideToolsTarget = getSideToolsTarget();
    const useDrawer = shouldUseDrawer() && drawerTarget;
    const target = useDrawer ? drawerTarget : sideToolsTarget || document.body;
    const finalTarget = target || document.body;
    const isFloating = finalTarget === document.body;
    const isSideTool = finalTarget === sideToolsTarget;
    const isCompact = isSideTool || isFloating;

    switcher.classList.toggle('plfjy-i18n-floating', isFloating);
    switcher.classList.toggle('plfjy-i18n-drawer', finalTarget === drawerTarget);
    switcher.classList.toggle('plfjy-i18n-side-tool', isSideTool);
    switcher.classList.toggle('plfjy-i18n-compact', isCompact);
    switcher.classList.toggle('right-bottom-tools', isSideTool);
    switcher.classList.toggle('flex', isSideTool);
    switcher.classList.toggle('justify-center', isSideTool);
    switcher.classList.toggle('items-center', isSideTool);

    if (switcher.parentElement !== finalTarget) {
      if (isSideTool) {
        const scrollTopTool = finalTarget.querySelector('.tool-scroll-to-top');
        finalTarget.insertBefore(switcher, scrollTopTool || null);
      } else {
        finalTarget.appendChild(switcher);
      }
    }

    updateOptionLabels(switcher.querySelector('select'));
    window.requestAnimationFrame(function () {
      updateOptionLabels(switcher.querySelector('select'));
    });
    syncAttribution();
  }

  function scheduleMount() {
    window.clearTimeout(mountTimer);
    mountTimer = window.setTimeout(mountSwitcher, 250);
  }

  function hideGoogleChrome() {
    if (!document.body) return;

    document.body.style.top = '0px';
    document.documentElement.style.marginTop = '0px';

    document
      .querySelectorAll(
        'body > .skiptranslate, iframe.skiptranslate, .goog-te-banner-frame',
      )
      .forEach(function (element) {
        element.style.display = 'none';
        element.style.visibility = 'hidden';
        element.style.height = '0';
      });
  }

  function scheduleGoogleChromeCleanup() {
    hideGoogleChrome();
    window.clearTimeout(cleanupTimer);
    cleanupTimer = window.setTimeout(hideGoogleChrome, 350);
  }

  function hideGoogleSpinner() {
    document
      .querySelectorAll("[class^='VIpgJd-ZVi9od-aZ2wEe'], [class*=' VIpgJd-ZVi9od-aZ2wEe']")
      .forEach(function (element) {
        element.style.display = 'none';
        element.style.visibility = 'hidden';
        element.style.opacity = '0';
        element.style.pointerEvents = 'none';
      });
  }

  function scheduleGoogleSpinnerCleanup() {
    window.clearTimeout(spinnerTimer);
    window.clearInterval(spinnerCleanupInterval);
    hideGoogleSpinner();

    spinnerTimer = window.setTimeout(function () {
      const stopAt = Date.now() + 30000;

      hideGoogleSpinner();
      spinnerCleanupInterval = window.setInterval(function () {
        hideGoogleSpinner();

        if (Date.now() >= stopAt) {
          window.clearInterval(spinnerCleanupInterval);
          spinnerCleanupInterval = null;
        }
      }, 500);
    }, 4500);
  }

  function initGoogleTranslateElement() {
    ensureGoogleElement();

    if (googleElementInitialized) {
      restoreSavedLanguage();
      return;
    }

    if (!window.google || !window.google.translate || !window.google.translate.TranslateElement) {
      return;
    }

    try {
      new window.google.translate.TranslateElement(
        {
          pageLanguage: PAGE_LANGUAGE,
          includedLanguages: INCLUDED_LANGUAGES,
          autoDisplay: false,
        },
        GOOGLE_ELEMENT_ID,
      );
      googleElementInitialized = true;
      scheduleGoogleChromeCleanup();
      scheduleGoogleSpinnerCleanup();
      restoreSavedLanguage();
    } catch (_) {}
  }

  window.googleTranslateElementInit = initGoogleTranslateElement;

  function loadGoogleTranslate() {
    if (window.google && window.google.translate && window.google.translate.TranslateElement) {
      initGoogleTranslateElement();
      return;
    }

    if (document.getElementById(GOOGLE_SCRIPT_ID) || googleScriptLoading) {
      return;
    }

    googleScriptLoading = true;

    const script = document.createElement('script');
    script.id = GOOGLE_SCRIPT_ID;
    script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    script.async = true;
    script.onerror = function () {
      googleScriptLoading = false;
    };

    document.head.appendChild(script);
  }

  function findGoogleComboWithRetry(callback, attempt) {
    const combo = document.querySelector('.goog-te-combo');
    const currentAttempt = attempt || 0;

    if (combo) {
      callback(combo);
      return;
    }

    if (currentAttempt >= 30) {
      return;
    }

    window.setTimeout(function () {
      findGoogleComboWithRetry(callback, currentAttempt + 1);
    }, 150);
  }

  function applyGoogleLanguage(lang) {
    if (!lang) return;

    loadGoogleTranslate();
    findGoogleComboWithRetry(function (combo) {
      if (combo.value === lang) {
        scheduleGoogleChromeCleanup();
        scheduleGoogleSpinnerCleanup();
        scheduleTranslatedTextFix();
        return;
      }

      combo.value = lang;
      combo.dispatchEvent(new Event('change'));
      scheduleGoogleChromeCleanup();
      scheduleGoogleSpinnerCleanup();
      scheduleTranslatedTextFix();
    });
  }

  function clearGoogleTranslateCookies() {
    const expires = 'expires=Thu, 01 Jan 1970 00:00:00 GMT';

    document.cookie = 'googtrans=; ' + expires + '; path=/';
    document.cookie = 'googtrans=; ' + expires + '; path=/; domain=.plfjy.top';
    document.cookie = 'googtrans=; ' + expires + '; path=/; domain=blog.plfjy.top';
  }

  function setGoogleTranslateCookie(lang) {
    const value = '/zh-CN/' + lang;

    document.cookie = 'googtrans=' + value + '; path=/';
    document.cookie = 'googtrans=' + value + '; path=/; domain=.plfjy.top';
    document.cookie = 'googtrans=' + value + '; path=/; domain=blog.plfjy.top';
  }

  function changeLanguage(lang) {
    if (!isSupportedLanguage(lang)) return;

    if (!lang) {
      saveLanguage('');
      clearGoogleTranslateCookies();
      window.location.reload();
      return;
    }

    saveLanguage(lang);
    setGoogleTranslateCookie(lang);
    applyGoogleLanguage(lang);
  }

  function isPageTranslatedByGoogle() {
    if (
      document.documentElement.classList.contains('translated-ltr') ||
      document.documentElement.classList.contains('translated-rtl')
    ) {
      return true;
    }

    return /(?:^|;\s*)googtrans=\/[^/]+\/(?!zh-CN(?:;|$))[^;]+/.test(document.cookie || '');
  }

  const LANGUAGE_PROMPT_COPY = {
    "": {
      title: "切换回简体中文？",
      subtitle: "以原文阅读此网站。",
      remember: "记住我的选择",
      confirm: "切换回简体中文",
      cancel: "取消",
      provider: "原文语言：简体中文",
    },
    "en": {
      title: "Switch to English?",
      subtitle: "This website can be translated into your preferred language.",
      remember: "Remember my choice",
      confirm: "Switch to English",
      cancel: "Cancel",
      provider: "Translation by Google",
    },
    "ja": {
      title: "日本語で表示しますか？",
      subtitle: "ブラウザーの優先言語に合わせて、このサイトを日本語に翻訳できます。",
      remember: "選択を記憶する",
      confirm: "日本語に切り替える",
      cancel: "キャンセル",
      provider: "翻訳：Google",
    },
    "zh-TW": {
      title: "切換至繁體中文？",
      subtitle: "您可以依照瀏覽器的偏好語言翻譯此網站。",
      remember: "記住我的選擇",
      confirm: "切換至繁體中文",
      cancel: "取消",
      provider: "翻譯由 Google 提供",
    },
    "ko": {
      title: "한국어로 전환할까요?",
      subtitle: "브라우저의 기본 언어로 이 웹사이트를 번역할 수 있습니다.",
      remember: "선택 기억하기",
      confirm: "한국어로 전환",
      cancel: "취소",
      provider: "Google 번역 제공",
    },
    "fr": {
      title: "Passer au français ?",
      subtitle: "Ce site peut être traduit dans votre langue préférée.",
      remember: "Mémoriser mon choix",
      confirm: "Passer au français",
      cancel: "Annuler",
      provider: "Traduction par Google",
    },
    "de": {
      title: "Zu Deutsch wechseln?",
      subtitle: "Diese Website kann in Ihre bevorzugte Sprache übersetzt werden.",
      remember: "Auswahl merken",
      confirm: "Zu Deutsch wechseln",
      cancel: "Abbrechen",
      provider: "Übersetzung von Google",
    },
    "es": {
      title: "¿Cambiar a español?",
      subtitle: "Este sitio puede traducirse a tu idioma preferido.",
      remember: "Recordar mi elección",
      confirm: "Cambiar a español",
      cancel: "Cancelar",
      provider: "Traducción de Google",
    },
    "ru": {
      title: "Переключиться на русский?",
      subtitle: "Этот сайт можно перевести на предпочитаемый вами язык.",
      remember: "Запомнить мой выбор",
      confirm: "Переключиться на русский",
      cancel: "Отмена",
      provider: "Перевод Google",
    },
  };

  function shouldShowLanguagePrompt(targetLang) {
    const currentLang = getSavedLanguage() || '';

    if (!document.body) return false;
    if (document.getElementById(LANGUAGE_PROMPT_ID)) return false;
    if (hasDismissedLanguagePrompt()) return false;
    if (targetLang === null || !isSupportedLanguage(targetLang)) return false;
    if (targetLang === currentLang) return false;

    return true;
  }

  function closeLanguagePrompt(prompt) {
    if (!prompt) return;

    prompt.classList.remove('plfjy-i18n-language-prompt-active');
    window.setTimeout(function () {
      if (prompt.parentElement) {
        prompt.parentElement.removeChild(prompt);
      }
    }, 220);
  }

  function createLanguagePrompt(targetLang) {
    const copy = LANGUAGE_PROMPT_COPY[targetLang];

    if (!copy || !isSupportedLanguage(targetLang) || document.getElementById(LANGUAGE_PROMPT_ID)) return null;

    const prompt = document.createElement('div');
    const backdrop = document.createElement('div');
    const card = document.createElement('div');
    const title = document.createElement('p');
    const subtitle = document.createElement('p');
    const rememberLabel = document.createElement('label');
    const rememberInput = document.createElement('input');
    const rememberText = document.createElement('span');
    const confirmButton = document.createElement('button');
    const cancelButton = document.createElement('button');
    const provider = document.createElement('p');

    prompt.id = LANGUAGE_PROMPT_ID;
    prompt.className = 'plfjy-i18n-language-prompt';
    prompt.lang = targetLang || PAGE_LANGUAGE;
    prompt.setAttribute('translate', 'no');
    prompt.classList.add('notranslate', 'plfjy-i18n-no-translate');

    backdrop.className = 'plfjy-i18n-language-prompt-backdrop';

    card.className = 'plfjy-i18n-language-prompt-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'plfjy-i18n-language-prompt-title');
    card.setAttribute('translate', 'no');
    card.classList.add('notranslate', 'plfjy-i18n-no-translate');

    title.id = 'plfjy-i18n-language-prompt-title';
    title.className = 'plfjy-i18n-language-prompt-title';
    title.textContent = copy.title;

    subtitle.className = 'plfjy-i18n-language-prompt-subtitle';
    subtitle.textContent = copy.subtitle;

    rememberLabel.className = 'plfjy-i18n-language-prompt-remember';
    rememberInput.type = 'checkbox';
    rememberText.textContent = copy.remember;

    confirmButton.type = 'button';
    confirmButton.className = 'plfjy-i18n-language-prompt-confirm';
    confirmButton.textContent = copy.confirm;

    cancelButton.type = 'button';
    cancelButton.className = 'plfjy-i18n-language-prompt-cancel';
    cancelButton.textContent = copy.cancel;

    provider.className = 'plfjy-i18n-language-prompt-provider';
    provider.textContent = copy.provider;

    function cancel() {
      dismissLanguagePrompt(rememberInput.checked);
      closeLanguagePrompt(prompt);
    }

    rememberLabel.appendChild(rememberInput);
    rememberLabel.appendChild(rememberText);

    card.appendChild(title);
    card.appendChild(subtitle);
    card.appendChild(rememberLabel);
    card.appendChild(confirmButton);
    card.appendChild(cancelButton);
    card.appendChild(provider);
    prompt.appendChild(backdrop);
    prompt.appendChild(card);

    confirmButton.addEventListener('click', function () {
      dismissLanguagePrompt(rememberInput.checked);
      closeLanguagePrompt(prompt);
      changeLanguage(targetLang);
    });
    cancelButton.addEventListener('click', cancel);
    backdrop.addEventListener('click', cancel);
    prompt.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        cancel();
      }
    });

    return prompt;
  }

  function showLanguagePromptIfNeeded() {
    const targetLang = getPreferredLanguageCode();
    if (!shouldShowLanguagePrompt(targetLang)) return;

    const prompt = createLanguagePrompt(targetLang);

    if (!prompt) return;

    document.body.appendChild(prompt);
    document.dispatchEvent(new CustomEvent('plfjy:i18n-language-prompt-mounted'));
    window.requestAnimationFrame(function () {
      prompt.classList.add('plfjy-i18n-language-prompt-active');
      const confirmButton = prompt.querySelector('.plfjy-i18n-language-prompt-confirm');

      if (confirmButton) {
        confirmButton.focus({ preventScroll: true });
      }
    });
  }

  function scheduleInitialLanguagePrompt() {
    if (window[LANGUAGE_PROMPT_CHECKED_FLAG]) return;

    window[LANGUAGE_PROMPT_CHECKED_FLAG] = true;
    window.clearTimeout(languagePromptTimer);
    languagePromptTimer = window.setTimeout(showLanguagePromptIfNeeded, 600);
  }

  function restoreSavedLanguage() {
    const savedLanguage = getSavedLanguage();
    const select = document.getElementById(SELECT_ID);

    if (!savedLanguage || !isSupportedLanguage(savedLanguage)) {
      return;
    }

    if (select) {
      select.value = savedLanguage;
    }

    window.clearTimeout(restoreTimer);
    restoreTimer = window.setTimeout(function () {
      applyGoogleLanguage(savedLanguage);
    }, 100);
  }

  function bindSwupEvents() {
    document.addEventListener('swup:contentReplaced', function () {
      markTypewriterAsNoTranslate();
      markCodeBlocksAsNoTranslate();
      syncLockedBrandTitles();
      scheduleMount();
      restoreSavedLanguage();
    });

    if (window.swup && typeof window.swup.on === 'function') {
      try {
        window.swup.on('contentReplaced', function () {
          markTypewriterAsNoTranslate();
          markCodeBlocksAsNoTranslate();
          syncLockedBrandTitles();
          scheduleMount();
          restoreSavedLanguage();
        });
      } catch (_) {}
    }
  }

  function observeDom() {
    if (observer || !document.body) return;

    observer = new MutationObserver(function () {
      hideGoogleSpinner();
      markTypewriterAsNoTranslate();
      markCodeBlocksAsNoTranslate();
      syncLockedBrandTitles();
      debounceTranslatedTextFix();
      scheduleMount();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    bodyClassObserver = new MutationObserver(function () {
      mountSwitcher();
    });
    bodyClassObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['class'],
    });
  }

  function init() {
    markTypewriterAsNoTranslate();
    markCodeBlocksAsNoTranslate();
    syncLockedBrandTitles();
    mountSwitcher();

    if (getSavedLanguage()) {
      loadGoogleTranslate();
    }

    restoreSavedLanguage();
    bindSwupEvents();
    observeDom();
    hideGoogleChrome();

    window.addEventListener('resize', scheduleMount);
    document.addEventListener('click', scheduleMount, true);

    scheduleInitialLanguagePrompt();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  window.PLFJYSimpleI18n = {
    mountSwitcher: mountSwitcher,
    applyLanguage: changeLanguage,
  };
})();
