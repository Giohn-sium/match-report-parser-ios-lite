import * as SecureStore from 'expo-secure-store';
import { AppDefaults, SinfoniaCredentials } from '../types/referto';

const SINFONIA_USER_STORAGE = 's4y_auto_username';
const SINFONIA_PASS_STORAGE = 's4y_auto_password';
const OPENROUTER_KEY_STORAGE = 's4y_openrouter_api_key';
const DEFAULTS_STORAGE = 's4y_auto_defaults_v1';

const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainService: 'com.example.refertos4yopen',
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

export const DEFAULT_APP_PREFERENCES: AppDefaults = {
  svolgimento: '1', // Disputata Regolarmente
  misureOrdine: '2', // Adeguate senza Forza Pubblica
  ambulanza: '2', // NON Presente
  intervalloMinuti: 10,
  ocrQuality: 'best',
};

async function getSafeItem(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key, SECURE_OPTIONS);
  } catch {
    return null;
  }
}

async function setAndVerify(key: string, value: string): Promise<void> {
  if (!value) {
    try {
      await SecureStore.deleteItemAsync(key, SECURE_OPTIONS);
    } catch {
      // Ignore missing key
    }
    return;
  }

  await SecureStore.setItemAsync(key, value, SECURE_OPTIONS);
  const check = await SecureStore.getItemAsync(key, SECURE_OPTIONS);
  if (check !== value) {
    throw new Error('Impossibile verificare il salvataggio nel Keychain iOS.');
  }
}

export async function getSinfoniaCredentials(): Promise<SinfoniaCredentials> {
  const [username, password] = await Promise.all([
    getSafeItem(SINFONIA_USER_STORAGE),
    getSafeItem(SINFONIA_PASS_STORAGE),
  ]);
  return {
    username: username ?? '',
    password: password ?? '',
  };
}

export async function setSinfoniaCredentials(
  creds: SinfoniaCredentials
): Promise<void> {
  await setAndVerify(SINFONIA_USER_STORAGE, creds.username.trim());
  await setAndVerify(SINFONIA_PASS_STORAGE, creds.password.trim());
}

export async function getOpenRouterApiKey(): Promise<string> {
  return (await getSafeItem(OPENROUTER_KEY_STORAGE)) ?? '';
}

export async function setOpenRouterApiKey(apiKey: string): Promise<void> {
  await setAndVerify(OPENROUTER_KEY_STORAGE, apiKey.trim());
}

export async function getAppDefaults(): Promise<AppDefaults> {
  try {
    const raw = await getSafeItem(DEFAULTS_STORAGE);
    if (!raw) return DEFAULT_APP_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<AppDefaults>;
    return {
      svolgimento: parsed.svolgimento ?? DEFAULT_APP_PREFERENCES.svolgimento,
      misureOrdine: parsed.misureOrdine ?? DEFAULT_APP_PREFERENCES.misureOrdine,
      ambulanza: parsed.ambulanza ?? DEFAULT_APP_PREFERENCES.ambulanza,
      intervalloMinuti:
        typeof parsed.intervalloMinuti === 'number' && parsed.intervalloMinuti >= 0
          ? parsed.intervalloMinuti
          : DEFAULT_APP_PREFERENCES.intervalloMinuti,
      ocrQuality: parsed.ocrQuality === 'fast' ? 'fast' : 'best',
    };
  } catch {
    return DEFAULT_APP_PREFERENCES;
  }
}

export async function setAppDefaults(defaults: AppDefaults): Promise<void> {
  await setAndVerify(DEFAULTS_STORAGE, JSON.stringify(defaults));
}
