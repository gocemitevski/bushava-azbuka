// Register Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js')
      .catch(function (err) {
        console.error('Service worker registration failed:', err);
      });
  });
}

(function () {
  'use strict';

  const isDev = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const log = isDev ? console.log.bind(console) : function () {};
  const error = console.error.bind(console);

  const audioBtn = document.getElementById('audio');
  const videoEl = document.getElementById('video');
  const buttonShare = document.querySelector('.btn-share');
  const navbarContent = document.getElementById('navbarSupportedContent');
  const liveRegion = document.getElementById('sr-status');

  // Grace period before falling back to muted playback if the browser pauses an
  // attempted unmute.
  const AUDIO_FALLBACK_DELAY_MS = 600;

  let currentRequestId = 0;
  let currentRequestController = null;

  initializeAudioPreference();

  // Share button handler
  if (buttonShare) {
    // Show share button if supported
    if (navigator.share) {
      buttonShare.classList.remove('d-none');
    }

    buttonShare.addEventListener('click', function () {
      if (navigator.share) {
        const descriptionEl = document.querySelector('meta[name="description"]');
        navigator.share({
          title: document.title,
          text: descriptionEl ? descriptionEl.getAttribute('content') : '',
          url: document.location.href
        })
          .then(function () {
            log('Successful share');
          })
          .catch(function (err) {
            error('Error sharing:', err);
          });
      } else {
        alert('Извинете, вашиот прелистувач не ја поддржува оваа можност.');
      }
    });
  }

  // Navigation button handlers
  document.addEventListener('click', function (e) {
    // Treat the brand/home link as SPA too, so the background video and its audio
    // keep playing instead of being reloaded with a new document.
    const brandLink = e.target.closest('.navbar-brand');
    if (brandLink) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
      }

      e.preventDefault();
      const brandUrl = brandLink.getAttribute('href');
      if (brandUrl.replace(/\/$/, '') === window.location.href.replace(/\/$/, '')) {
        return;
      }
      switchLetter(brandUrl);
      return;
    }

    const navBtn = e.target.closest('.btn-nav');
    if (navBtn) {
      e.preventDefault();
      switchLetter(navBtn.getAttribute('href'));
      return;
    }

    const navLink = e.target.closest('.navbar-nav .nav-link');
    if (navLink) {
      e.preventDefault();
      closeNavbar();
      setActiveNavItem(navLink.getAttribute('href'));
      switchLetter(navLink.getAttribute('href'));
    }
  });

  // Audio toggle handler
  if (audioBtn && videoEl) {
    audioBtn.addEventListener('click', function () {
      if (videoEl.muted) {
        videoEl.muted = false;
        saveAudioPreference(true);
        playBackgroundVideo();
      } else {
        videoEl.muted = true;
        saveAudioPreference(false);
      }
      audioIconToggle();
    });
  }

  let wasUnmutedBeforeModal = false;
  let isVideoModalOpen = false;

  // Pause the decorative background video if the visitor asked for less motion or data
  startBackgroundVideo();

  // Modal handlers - use namespaced events to prevent duplicates
  document.addEventListener('show.bs.modal', function (e) {
    if (e.target.id !== 'videoEpizoda') {
      return;
    }

    isVideoModalOpen = true;
    wasUnmutedBeforeModal = videoEl ? !videoEl.muted : false;
    if (videoEl) {
      videoEl.muted = true;
    }
    audioIconToggle();

    const videoPlaceholder = document.getElementById('videoPlaceholder');
    if (!videoPlaceholder) {
      return;
    }
    const existingIframe = document.getElementById('videoIframe');
    if (existingIframe) {
      existingIframe.remove();
    }

    const videoIframe = document.createElement('iframe');
    videoIframe.id = 'videoIframe';
    videoIframe.width = 560;
    videoIframe.height = 315;
    videoIframe.src = encodeURI(videoPlaceholder.getAttribute('data-src'));
    videoIframe.frameBorder = '0';
    videoIframe.allow = 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture';
    videoIframe.allowFullscreen = true;

    const modalTitle = document.querySelector('#videoEpizoda .modal-title');
    videoIframe.title = modalTitle ? modalTitle.textContent.trim() : 'Видео';

    videoPlaceholder.parentElement.appendChild(videoIframe);
  });

  document.addEventListener('hide.bs.modal', function (e) {
    if (e.target.id !== 'videoEpizoda') {
      return;
    }

    isVideoModalOpen = false;
    const iframe = document.getElementById('videoIframe');

    // Restore only what was audible before the modal. Do not apply a pending saved
    // preference here: closing the modal must not start sound that was muted before it.
    if (videoEl && !videoEl.paused && wasUnmutedBeforeModal) {
      videoEl.muted = false;
      playBackgroundVideo();
    }
    audioIconToggle();

    if (iframe) {
      iframe.remove();
    }
  });

  // Remember the current entry so Back/Forward can restore it, including the home page
  const initialContent = document.getElementById('content');
  history.replaceState({
    'title': document.title,
    'content': initialContent ? initialContent.innerHTML : ''
  }, '', window.location.href);

  // Browser back/forward handler
  window.addEventListener('popstate', function (e) {
    cancelPendingLetterRequest();
    dismissOpenModals();

    if (e.state) {
      document.title = e.state.title;
      const contentEl = document.getElementById('content');
      if (contentEl) {
        contentEl.classList.remove('is-loading');
        contentEl.removeAttribute('aria-busy');
        contentEl.classList.toggle('empty', !e.state.content.trim());
        contentEl.innerHTML = e.state.content;
      }

      // Update active nav item
      setActiveNavItem(window.location.href);
      announce(document.title);
    }
  });

  function readAudioPreference() {
    try {
      return localStorage.getItem('isUnmuted') === '1';
    } catch (e) {
      return false;
    }
  }

  function saveAudioPreference(unmuted) {
    try {
      localStorage.setItem('isUnmuted', unmuted ? '1' : '0');
    } catch (e) {
      // Storage can be unavailable (for example in private mode); the toggle still
      // works for this page, only cross-load persistence is lost.
    }
  }

  function initializeAudioPreference() {
    try {
      if (localStorage.getItem('isUnmuted') === null) {
        localStorage.setItem('isUnmuted', '0');
      }
    } catch (e) {
      // Storage can be unavailable; default to muted.
    }
  }

  function startBackgroundVideo() {
    if (!videoEl) {
      return;
    }

    const connection = navigator.connection || {};
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lowData = connection.saveData === true ||
      connection.effectiveType === 'slow-2g' ||
      connection.effectiveType === '2g' ||
      connection.effectiveType === '3g';

    videoEl.muted = true;
    audioIconToggle();

    if (prefersReducedMotion || lowData) {
      videoEl.pause();
      return;
    }

    if (!readAudioPreference()) {
      return;
    }

    // Browsers may block unmuted autoplay, so the saved preference is applied on the
    // first pointer or keyboard activation. The audio button toggles itself, and the
    // video opener must not start background sound just before the modal mutes it; the
    // next interaction applies the preference instead.
    const applySavedAudioOnInteraction = function (e) {
      if (isVideoModalOpen) {
        return;
      }
      if (e.target && e.target.closest &&
        e.target.closest('#audio, .btn-video, [data-bs-target="#videoEpizoda"]')) {
        return;
      }

      // Keyboard activation only: Tab/scroll keys should not start audio on their own.
      if (e.type === 'keydown') {
        const isActivationKey = e.key === 'Enter' || e.key === ' ';
        const isInteractiveTarget = e.target && e.target.closest &&
          e.target.closest('a, button, [role="button"]');
        if (!isActivationKey || !isInteractiveTarget) {
          return;
        }
      }

      document.removeEventListener('pointerdown', applySavedAudioOnInteraction);
      document.removeEventListener('keydown', applySavedAudioOnInteraction);

      if (!readAudioPreference()) {
        return;
      }
      if (videoEl.muted) {
        videoEl.muted = false;
        audioIconToggle();
      }
      playBackgroundVideo();
    };

    document.addEventListener('pointerdown', applySavedAudioOnInteraction);
    document.addEventListener('keydown', applySavedAudioOnInteraction);

    if (videoEl.paused) {
      videoEl.play().catch(function () {});
    }
  }

  function playBackgroundVideo() {
    if (!videoEl) {
      return;
    }

    const fallBackToMuted = function () {
      if (!videoEl.paused) {
        return;
      }
      videoEl.muted = true;
      audioIconToggle();
      videoEl.play().catch(function () {});
    };

    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(fallBackToMuted);
    }

    // Some browsers pause instead of rejecting when unmuted autoplay is blocked.
    window.setTimeout(function () {
      if (!document.hidden && videoEl.paused && !videoEl.muted) {
        fallBackToMuted();
      }
    }, AUDIO_FALLBACK_DELAY_MS);
  }

  function setActiveNavItem(url) {
    document.querySelectorAll('.navbar-nav .nav-item').forEach(function (el) {
      el.classList.remove('active');
    });
    document.querySelectorAll('.navbar-nav .nav-link').forEach(function (link) {
      if (link.getAttribute('href') === url) {
        link.parentElement.classList.add('active');
      }
    });
  }

  function audioIconToggle() {
    if (audioBtn) {
      const isOn = Boolean(videoEl && !videoEl.muted);
      audioBtn.classList.toggle('on', isOn);
      audioBtn.setAttribute('aria-pressed', String(isOn));
    }
  }

  function closeNavbar() {
    if (!navbarContent || !navbarContent.classList.contains('show')) {
      return;
    }

    if (window.bootstrap && window.bootstrap.Collapse) {
      window.bootstrap.Collapse.getOrCreateInstance(navbarContent, { toggle: false }).hide();
      return;
    }

    navbarContent.classList.remove('show');
    const toggler = document.querySelector('.navbar-toggler');
    if (toggler) {
      toggler.classList.add('collapsed');
      toggler.setAttribute('aria-expanded', 'false');
    }
  }

  function setContentBusy(busy) {
    const contentEl = document.getElementById('content');
    if (!contentEl) {
      return;
    }

    contentEl.classList.toggle('is-loading', busy);
    document.body.classList.toggle('is-loading', busy);
    if (busy) {
      contentEl.setAttribute('aria-busy', 'true');
    } else {
      contentEl.removeAttribute('aria-busy');
    }
  }

  function cancelPendingLetterRequest() {
    currentRequestId += 1;
    if (currentRequestController) {
      currentRequestController.abort();
      currentRequestController = null;
    }
    setContentBusy(false);
  }

  function dismissOpenModals() {
    const openModal = document.querySelector('.modal.show');
    if (!openModal) {
      return;
    }

    const isVideoModal = openModal.id === 'videoEpizoda';
    const modal = window.bootstrap && window.bootstrap.Modal
      ? window.bootstrap.Modal.getInstance(openModal)
      : null;

    if (modal) {
      modal.hide();
    }

    if (isVideoModal) {
      isVideoModalOpen = false;
      // Restore only the pre-modal audible state; a pending saved preference is applied
      // by the next user interaction, not by dismissing the modal.
      if (videoEl && !videoEl.paused && wasUnmutedBeforeModal) {
        videoEl.muted = false;
      }
      audioIconToggle();
      const iframe = document.getElementById('videoIframe');
      if (iframe) {
        iframe.remove();
      }
    }

    // The content swap removes the modal element before Bootstrap's transition
    // cleanup can run, so drop the backdrop and unlock the page explicitly.
    document.querySelectorAll('.modal-backdrop').forEach(function (el) {
      el.remove();
    });
    document.body.classList.remove('modal-open');
    document.body.style.removeProperty('overflow');
    document.body.style.removeProperty('padding-right');
  }

  function announce(message) {
    if (liveRegion) {
      liveRegion.textContent = message;
    }
  }

  function switchLetter(url) {
    // Don't reload current letter
    if (url === window.location.href) {
      return;
    }

    // Track latest request so stale responses are ignored
    const requestId = ++currentRequestId;
    if (currentRequestController) {
      currentRequestController.abort();
    }
    currentRequestController = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const controller = currentRequestController;
    setContentBusy(true);

    // Send a Get request to the URL
    fetch(url, controller ? { signal: controller.signal } : {})
      .then(function (response) {
        if (!response.ok) {
          throw new Error('HTTP ' + response.status + ' for ' + url);
        }
        return response.text();
      })
      .then(function (data) {
        if (requestId !== currentRequestId) {
          return;
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(data, 'text/html');

        // Get the title of the new page
        const newTitle = doc.querySelector('title').textContent;

        // Set the title to the new title
        document.title = newTitle;

        // Replace the content
        const newContent = doc.querySelector('#content').innerHTML;
        const contentEl = document.getElementById('content');
        if (contentEl) {
          setContentBusy(false);
          contentEl.classList.toggle('empty', !newContent.trim());
          contentEl.innerHTML = newContent;
        }
        currentRequestController = null;

        // Start the new letter from the top
        window.scrollTo(0, 0);

        // Mark current letter in main navigation
        setActiveNavItem(url);
        announce(newTitle);

        // Push a new state to the browser
        history.pushState({
          'title': document.title,
          'content': newContent
        }, newTitle, url);
      })
      .catch(function (err) {
        if (requestId !== currentRequestId || err.name === 'AbortError') {
          return;
        }

        currentRequestController = null;
        setContentBusy(false);
        setActiveNavItem(window.location.href);
        announce('Не успеавме да ја вчитаме буквата. Обидете се повторно.');
        error('Error loading letter:', err);
      });
  }

})();
