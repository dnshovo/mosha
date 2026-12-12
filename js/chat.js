/* ==========================================================================
   Mosha vs Tumi — In-Game Mosha Guru AI Chat Controller
   - Lives inside the game screen (opened from the top HUD bar)
   - Receives REST URL & WP Nonce securely from parent WordPress page via
     origin-verified postMessage (API key stays strictly in WordPress PHP)
   - Reads live game state directly from MoshaVsTumiGame.getLiveContext()
   - Shows "Chat works only on the WordPress site" when opened as a local file
   ========================================================================== */

(function (global) {
  'use strict';

  const MG = (global.MoshaGame = global.MoshaGame || {});

  class MoshaChatController {
    constructor(game) {
      this.game = game;

      // DOM
      this.btnToggle = document.getElementById('btn-chat');
      this.screenChat = document.getElementById('screen-chat');
      this.btnClose = document.getElementById('btn-chat-close');
      this.btnClear = document.getElementById('btn-chat-clear');
      this.liveCtxEl = document.getElementById('chat-live-ctx');
      this.offlineEl = document.getElementById('chat-offline-notice');
      this.messagesEl = document.getElementById('chat-messages');
      this.typingEl = document.getElementById('chat-typing');
      this.errorEl = document.getElementById('chat-error');
      this.chipsEl = document.getElementById('chat-chips');
      this.formEl = document.getElementById('chat-form');
      this.inputEl = document.getElementById('chat-input');
      this.sendBtn = document.getElementById('chat-send-btn');
      this.charCountEl = document.getElementById('chat-char-count');

      // Runtime state
      this.isOpen = false;
      this.isSending = false;
      this.history = [];

      // WordPress REST config (delivered via secure postMessage from parent page)
      this.wpConfig = null;
      this.maxLength = 400;
      this.isFileProtocol = global.location && global.location.protocol === 'file:';
      this.isEmbedded = global.parent && global.parent !== global;

      this._bindEvents();
      this._initWordPressBridge();
      this._syncAvailabilityUI();
      this._updateCharCount();
    }

    _getExpectedParentOrigin() {
      if (this.isFileProtocol) return null;
      // Same-origin embed (default [mosha_game] shortcode)
      if (global.location && global.location.origin && global.location.origin !== 'null') {
        // If embedded cross-origin via custom game URL, trust document.referrer's origin
        if (document.referrer) {
          try {
            const refOrigin = new URL(document.referrer).origin;
            if (refOrigin && refOrigin !== 'null') {
              return refOrigin;
            }
          } catch (_) {
            // Fall back to location.origin
          }
        }
        return global.location.origin;
      }
      return null;
    }

    _initWordPressBridge() {
      if (this.isFileProtocol || !this.isEmbedded) {
        return;
      }

      const expectedOrigin = this._getExpectedParentOrigin();
      if (!expectedOrigin) return;

      global.addEventListener('message', (event) => {
        if (!event || event.source !== global.parent) return;
        if (event.origin !== expectedOrigin) return;

        const data = event.data;
        if (!data || typeof data !== 'object' || data.type !== 'MOSHA_GURU_CONFIG') {
          return;
        }
        if (typeof data.restUrl !== 'string' || !data.restUrl || typeof data.nonce !== 'string' || !data.nonce) {
          return;
        }

        const limit = Number(data.maxLength);
        this.maxLength = Number.isFinite(limit) && limit >= 50 && limit <= 1000 ? Math.floor(limit) : 400;
        this.wpConfig = {
          restUrl: data.restUrl,
          nonce: data.nonce
        };

        if (this.inputEl) {
          this.inputEl.maxLength = this.maxLength;
        }
        this._syncAvailabilityUI();
        this._updateCharCount();
      });

      // Notify parent WordPress page that the game iframe is ready for config
      try {
        global.parent.postMessage({ type: 'MOSHA_GURU_READY' }, expectedOrigin);
      } catch (_) {
        // Ignore if parent origin cannot receive message
      }
    }

    _isChatAvailable() {
      return Boolean(!this.isFileProtocol && this.wpConfig && this.wpConfig.restUrl && this.wpConfig.nonce);
    }

    _syncAvailabilityUI() {
      const available = this._isChatAvailable();
      if (this.offlineEl) {
        this.offlineEl.textContent = 'Chat works only on the WordPress site';
        this.offlineEl.classList.toggle('hidden', available);
      }
      if (this.inputEl) {
        this.inputEl.disabled = !available || this.isSending;
        this.inputEl.placeholder = available
          ? 'Ask in English or Banglish...'
          : 'Chat works only on the WordPress site';
      }
      if (this.sendBtn) {
        this.sendBtn.disabled = !available || this.isSending;
      }
      if (this.chipsEl) {
        const chips = this.chipsEl.querySelectorAll('.chat-chip');
        for (let i = 0; i < chips.length; i++) {
          chips[i].disabled = !available || this.isSending;
        }
      }
    }

    _bindEvents() {
      if (this.btnToggle) {
        this.btnToggle.addEventListener('click', () => this.toggle());
      }
      if (this.btnClose) {
        this.btnClose.addEventListener('click', () => this.close());
      }
      if (this.btnClear) {
        this.btnClear.addEventListener('click', () => {
          this.history = [];
          this._clearError();
          this.messagesEl.innerHTML = '';
          this._appendMessage(
            'assistant',
            'Chat cleared! 🩴 Ask me anything about Mosha vs Tumi in English or Banglish.'
          );
        });
      }
      if (this.inputEl) {
        this.inputEl.addEventListener('input', () => this._updateCharCount());
      }
      if (this.formEl) {
        this.formEl.addEventListener('submit', (e) => {
          e.preventDefault();
          this.sendMessage(this.inputEl.value);
        });
      }
      if (this.chipsEl) {
        this.chipsEl.addEventListener('click', (e) => {
          const chip = e.target.closest('.chat-chip');
          if (!chip || chip.disabled) return;
          const prompt = chip.getAttribute('data-prompt');
          if (prompt) {
            this.sendMessage(prompt);
          }
        });
      }
    }

    toggle() {
      if (this.isOpen) {
        this.close();
      } else {
        this.open();
      }
    }

    open() {
      if (this.isOpen) return;
      this.isOpen = true;
      if (this.screenChat) this.screenChat.classList.remove('hidden');
      if (this.btnToggle) {
        this.btnToggle.classList.add('active');
        this.btnToggle.setAttribute('aria-expanded', 'true');
      }

      this._refreshLiveContextHeader();
      this._syncAvailabilityUI();

      // Pause game while chat is open
      if (this.game && typeof this.game.onChatOpen === 'function') {
        this.game.onChatOpen();
      }

      if (this._isChatAvailable() && this.inputEl) {
        this.inputEl.focus();
      }
      this._scrollToBottom();
    }

    close() {
      if (!this.isOpen) return;
      this.isOpen = false;
      if (this.screenChat) this.screenChat.classList.add('hidden');
      if (this.btnToggle) {
        this.btnToggle.classList.remove('active');
        this.btnToggle.setAttribute('aria-expanded', 'false');
      }

      // Resume game if it wasn't paused before opening chat
      if (this.game && typeof this.game.onChatClose === 'function') {
        this.game.onChatClose();
      }
    }

    _refreshLiveContextHeader() {
      if (!this.liveCtxEl || !this.game || typeof this.game.getLiveContext !== 'function') {
        return;
      }
      const ctx = this.game.getLiveContext();
      this.liveCtxEl.textContent =
        'Score: ' + ctx.score +
        ' • Lvl ' + ctx.level +
        ' • Sleep: ' + ctx.sleepMeter + '%' +
        ' • AI: ' + ctx.mosquitoState;
    }

    _scrollToBottom() {
      if (this.messagesEl) {
        this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
      }
    }

    _showError(msg) {
      if (!this.errorEl) return;
      this.errorEl.textContent = msg;
      this.errorEl.classList.remove('hidden');
    }

    _clearError() {
      if (!this.errorEl) return;
      this.errorEl.textContent = '';
      this.errorEl.classList.add('hidden');
    }

    _setTyping(visible) {
      if (!this.typingEl) return;
      this.typingEl.classList.toggle('hidden', !visible);
      if (visible) this._scrollToBottom();
    }

    _appendMessage(role, text) {
      if (!this.messagesEl) return;
      const wrap = document.createElement('div');
      wrap.className = 'chat-msg ' + (role === 'user' ? 'chat-msg-user' : 'chat-msg-bot');

      const bubble = document.createElement('div');
      bubble.className = 'chat-bubble';
      bubble.textContent = text;

      wrap.appendChild(bubble);
      this.messagesEl.appendChild(wrap);
      this._scrollToBottom();
    }

    _updateCharCount() {
      if (!this.charCountEl || !this.inputEl) return;
      const len = this.inputEl.value.length;
      this.charCountEl.textContent = len + ' / ' + this.maxLength;
      this.charCountEl.style.color = len >= this.maxLength ? '#ff4d6d' : '#8f9cd1';
    }

    async sendMessage(rawText) {
      if (this.isSending) return;
      this._clearError();

      if (!this._isChatAvailable()) {
        this._showError('Chat works only on the WordPress site');
        return;
      }

      const text = String(rawText || '').trim();
      if (!text) {
        this._showError('Please type a message first!');
        return;
      }
      if (text.length > this.maxLength) {
        this._showError('Message is too long! Max ' + this.maxLength + ' characters.');
        return;
      }

      this.isSending = true;
      this._syncAvailabilityUI();
      this._appendMessage('user', text);
      this.inputEl.value = '';
      this._updateCharCount();
      this._setTyping(true);

      const gameContext = this.game && typeof this.game.getLiveContext === 'function'
        ? this.game.getLiveContext()
        : null;
      const historyPayload = this.history.slice(-10);

      try {
        const res = await fetch(this.wpConfig.restUrl, {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-WP-Nonce': this.wpConfig.nonce
          },
          body: JSON.stringify({
            message: text,
            history: historyPayload,
            gameContext: gameContext
          })
        });

        let data = null;
        try {
          data = await res.json();
        } catch (_) {
          data = null;
        }

        if (!res.ok) {
          const errMsg =
            (data && data.message) ||
            (res.status === 429
              ? 'Too many messages! Please wait a moment.'
              : 'Something went wrong (HTTP ' + res.status + ').');
          this._showError(errMsg);
          return;
        }

        const reply = data && data.reply ? String(data.reply) : 'Bzzz... I had no words for that!';
        this._appendMessage('assistant', reply);

        this.history.push({ role: 'user', content: text });
        this.history.push({ role: 'assistant', content: reply });
        if (this.history.length > 10) {
          this.history = this.history.slice(-10);
        }
      } catch (_) {
        this._showError('Network error! Could not reach Mosha Guru server.');
      } finally {
        this._setTyping(false);
        this.isSending = false;
        this._syncAvailabilityUI();
        if (this.isOpen && this._isChatAvailable() && this.inputEl) {
          this.inputEl.focus();
        }
      }
    }
  }

  MG.MoshaChatController = MoshaChatController;
})(window);
