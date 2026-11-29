// src/core/EventBus.js
import {
  isDebugLoggingEnabled,
  registerDebugLoggingController,
} from './debugLogging.js';

export class EventBus {
  constructor() {
    this.events = new Map();
    this.debug = isDebugLoggingEnabled();
    this._unregisterDebugController = registerDebugLoggingController(
      'EventBus',
      (enabled) => {
        this.debug = enabled;
      }
    );

    if (this.debug) {
      console.log('[EventBus] Initialized');
    }
  }

  // Registrar listener para evento
  on(eventName, callback, context = null) {
    if (typeof eventName !== 'string') {
      console.error('[EventBus] Event name must be string:', eventName);
      return;
    }

    if (typeof callback !== 'function') {
      console.error('[EventBus] Callback must be function:', callback);
      return;
    }

    if (!this.events.has(eventName)) {
      this.events.set(eventName, []);
    }

    this.events.get(eventName).push({ callback, context });

    if (this.debug) {
      console.log(`[EventBus] Registered listener for: ${eventName}`);
    }
  }

  // Disparar evento
  emit(eventName, data = null) {
    if (this.debug) {
      console.log(`[EventBus] Emitting: ${eventName}`, data);
    }
    this.emitSilently(eventName, data);
  }

  // Disparar evento sem logar no console (para eventos de alta frequência).
  // off() never edits a list being sent (it swaps in a copy and marks the
  // removed entry), so a removal mid-emit skips nobody; a listener added
  // mid-emit lands past the length read here and waits for the next emit.
  emitSilently(eventName, data = null) {
    const listeners = this.events.get(eventName);
    if (!listeners) return;
    for (let i = 0, count = listeners.length; i < count; i++) {
      const { callback, context, removed } = listeners[i];
      if (removed) continue;
      try {
        if (context) {
          callback.call(context, data);
        } else {
          callback(data);
        }
      } catch (error) {
        console.error(`[EventBus] Error in listener for ${eventName}:`, error);
      }
    }
  }

  // Remover listener específico
  off(eventName, callback) {
    if (this.events.has(eventName)) {
      const listeners = this.events.get(eventName);
      const index = listeners.findIndex(
        (listener) => listener.callback === callback
      );
      if (index > -1) {
        listeners[index].removed = true;
        this.events.set(
          eventName,
          listeners.filter((_, i) => i !== index)
        );
        if (this.debug) {
          console.log(`[EventBus] Removed listener for: ${eventName}`);
        }
      }
    }
  }

  // Remover todos os listeners de um evento
  clear(eventName) {
    if (this.events.has(eventName)) {
      for (const listener of this.events.get(eventName)) {
        listener.removed = true;
      }
      this.events.delete(eventName);
      if (this.debug) {
        console.log(`[EventBus] Cleared all listeners for: ${eventName}`);
      }
    }
  }

  // Debug: listar todos os eventos
  listEvents() {
    const eventNames = Array.from(this.events.keys());
    console.log('[EventBus] Registered events:', eventNames);
    eventNames.forEach((name) => {
      console.log(`  ${name}: ${this.events.get(name).length} listeners`);
    });
  }

  // Limpar tudo
  destroy() {
    this.events.clear();
    if (typeof this._unregisterDebugController === 'function') {
      this._unregisterDebugController();
      this._unregisterDebugController = null;
    }

    if (this.debug) {
      console.log('[EventBus] Destroyed');
    }
  }
}

// Singleton global
export const gameEvents = new EventBus();

// No global exposure in browsers; use DI to access the singleton.
