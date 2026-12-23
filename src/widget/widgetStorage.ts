import { Platform } from 'react-native';

/** Shared with the widget target (targets/widget/expo-target.config.js). */
export const WIDGET_APP_GROUP = 'group.com.pekcan.rectuzzle';
/** UserDefaults key the widget reads (targets/widget/Snapshot.swift). */
export const WIDGET_SNAPSHOT_KEY = 'rectuzzle.widget.snapshot.v1';

export interface WidgetStorage {
  /** Saves the snapshot JSON and asks iOS to redraw the widgets. */
  write(json: string): void;
}

const noopStorage: WidgetStorage = { write: () => {} };

function createNativeStorage(): WidgetStorage {
  // Loaded lazily: the module only exists in iOS builds made after prebuild.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { ExtensionStorage } = require('@bacons/apple-targets') as typeof import('@bacons/apple-targets');
  const storage = new ExtensionStorage(WIDGET_APP_GROUP);
  return {
    write(json) {
      storage.set(WIDGET_SNAPSHOT_KEY, json);
      ExtensionStorage.reloadWidget();
    },
  };
}

let shared: WidgetStorage | null = null;

/** Widgets exist only on iOS; elsewhere writes do nothing. */
export function widgetStorage(): WidgetStorage {
  if (shared === null) {
    try {
      shared = Platform.OS === 'ios' ? createNativeStorage() : noopStorage;
    } catch {
      shared = noopStorage;
    }
  }
  return shared;
}
