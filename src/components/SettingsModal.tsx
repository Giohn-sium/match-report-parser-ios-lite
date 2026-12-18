import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AMBULANZA_OPTIONS,
  ORDINE_OPTIONS,
  SVOLGIMENTO_OPTIONS,
} from '../constants/sinfoniaSchema';
import {
  DEFAULT_APP_PREFERENCES,
  getAppDefaults,
  getOpenRouterApiKey,
  getSinfoniaCredentials,
  setAppDefaults,
  setOpenRouterApiKey,
  setSinfoniaCredentials,
} from '../services/secureSettings';
import { AppDefaults } from '../types/referto';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSaved: (
    defaults: AppDefaults,
    hasSinfoniaCreds: boolean,
    hasOpenRouterKey: boolean
  ) => void;
}

export const SettingsModal: React.FC<Props> = ({ visible, onClose, onSaved }) => {
  const [orKey, setOrKey] = useState('');
  const [showOrKey, setShowOrKey] = useState(false);
  const [savedHasOrKey, setSavedHasOrKey] = useState(false);

  const [s4yUser, setS4yUser] = useState('');
  const [s4yPass, setS4yPass] = useState('');
  const [defaults, setDefaults] = useState<AppDefaults>(DEFAULT_APP_PREFERENCES);
  const [showPass, setShowPass] = useState(false);
  const [savedHasCreds, setSavedHasCreds] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setIsLoading(true);

    (async () => {
      try {
        const [apiKey, creds, d] = await Promise.all([
          getOpenRouterApiKey(),
          getSinfoniaCredentials(),
          getAppDefaults(),
        ]);
        if (cancelled) return;
        setOrKey(apiKey);
        setSavedHasOrKey(Boolean(apiKey.trim()));
        setS4yUser(creds.username);
        setS4yPass(creds.password);
        setDefaults(d);
        setSavedHasCreds(Boolean(creds.username.trim() && creds.password.trim()));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visible]);

  const handleOpenOpenRouterKeys = async () => {
    const url = 'https://openrouter.ai/keys';
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Errore apertura link', `Apri manualmente ${url} in Safari.`);
    }
  };

  const handleSave = async () => {
    if (isLoading || isSaving) return;

    const cleanOrKey = orKey.trim();
    if (cleanOrKey && !cleanOrKey.startsWith('sk-or-')) {
      Alert.alert(
        'Formato chiave OpenRouter',
        'La chiave OpenRouter di solito inizia con "sk-or-". Controlla di averla copiata correttamente da openrouter.ai/keys.'
      );
      return;
    }

    const u = s4yUser.trim();
    const p = s4yPass.trim();
    if ((u && !p) || (!u && p)) {
      Alert.alert(
        'Credenziali incomplete',
        'Inserisci sia Utente che Password Sinfonia4You (oppure lascia entrambi vuoti).'
      );
      return;
    }

    if (p && !/^[A-Za-z0-9._-]+$/.test(p)) {
      Alert.alert(
        'Formato Password',
        'La password Sinfonia4You accetta solo lettere, numeri, punti (.), trattini (-) e underscore (_).'
      );
      return;
    }

    try {
      setIsSaving(true);
      await setOpenRouterApiKey(cleanOrKey);
      await setSinfoniaCredentials({ username: u, password: p });
      await setAppDefaults(defaults);

      const [verifiedOrKey, verifiedCreds] = await Promise.all([
        getOpenRouterApiKey(),
        getSinfoniaCredentials(),
      ]);
      const orOk = Boolean(verifiedOrKey.trim());
      const credsOk = Boolean(
        verifiedCreds.username.trim() && verifiedCreds.password.trim()
      );
      setSavedHasOrKey(orOk);
      setSavedHasCreds(credsOk);

      onSaved(defaults, credsOk, orOk);
      Alert.alert(
        'Salvato e verificato',
        'Chiave OpenRouter, credenziali Sinfonia4You e impostazioni salvate nel Keychain iOS.'
      );
      onClose();
    } catch (err: any) {
      Alert.alert(
        'Errore salvataggio',
        err?.message ?? 'Impossibile salvare nel Keychain iOS.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Impostazioni · referto-s4y-open</Text>
          <Pressable onPress={onClose}>
            <Text style={styles.closeBtn}>Chiudi</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              Chiave API OpenRouter (Modelli Vision :free)
            </Text>
            {savedHasOrKey && (
              <View style={styles.savedBadge}>
                <Text style={styles.savedBadgeText}>Salvata ✓</Text>
              </View>
            )}
          </View>
          <Text style={styles.hint}>
            Gratuita senza carta di credito su openrouter.ai/keys. L&apos;app usa
            esclusivamente modelli Vision gratuiti (:free, es. Nemotron 3.5 Super
            VL e Gemma 4) e salva la chiave solo nel Keychain cifrato del tuo iPhone.
          </Text>

          <Pressable
            style={styles.linkBtn}
            onPress={handleOpenOpenRouterKeys}
          >
            <Text style={styles.linkBtnText}>Apri openrouter.ai/keys ↗</Text>
          </Pressable>

          <Text style={styles.label}>OpenRouter API Key</Text>
          <View style={styles.secretRow}>
            <TextInput
              style={styles.secretInput}
              value={orKey}
              onChangeText={setOrKey}
              placeholder="sk-or-v1-..."
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry={!showOrKey}
            />
            <Pressable
              style={styles.toggleBtn}
              onPress={() => setShowOrKey((v) => !v)}
            >
              <Text style={styles.toggleBtnText}>
                {showOrKey ? 'Nascondi' : 'Mostra'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              Credenziali Sinfonia4You (Accesso Automatico)
            </Text>
            {savedHasCreds && (
              <View style={styles.savedBadge}>
                <Text style={styles.savedBadgeText}>Salvate ✓</Text>
              </View>
            )}
          </View>
          <Text style={styles.hint}>
            Permettono all&apos;app di accedere a Sinfonia4You, aprire Gestione
            Referti e compilare la bozza in automatico. Salvate solo nel Keychain
            cifrato del tuo iPhone.
          </Text>

          <Text style={styles.label}>Codice Meccanografico / Utente</Text>
          <TextInput
            style={styles.input}
            value={s4yUser}
            onChangeText={setS4yUser}
            placeholder="Es. 12345678"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="username"
          />

          <Text style={styles.label}>Password Sinfonia4You</Text>
          <View style={styles.secretRow}>
            <TextInput
              style={styles.secretInput}
              value={s4yPass}
              onChangeText={setS4yPass}
              placeholder="Password Sinfonia4You"
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry={!showPass}
              textContentType="password"
            />
            <Pressable
              style={styles.toggleBtn}
              onPress={() => setShowPass((v) => !v)}
            >
              <Text style={styles.toggleBtnText}>
                {showPass ? 'Nascondi' : 'Mostra'}
              </Text>
            </Pressable>
          </View>

          <Text style={styles.sectionTitle}>Default Referto</Text>

          <Text style={styles.label}>Intervallo predefinito (minuti)</Text>
          <TextInput
            style={styles.input}
            value={String(defaults.intervalloMinuti)}
            onChangeText={(t) =>
              setDefaults((prev) => ({
                ...prev,
                intervalloMinuti: parseInt(t.replace(/[^0-9]/g, ''), 10) || 0,
              }))
            }
            keyboardType="number-pad"
          />

          <Text style={styles.label}>Svolgimento</Text>
          <View style={styles.chipWrap}>
            {SVOLGIMENTO_OPTIONS.slice(0, 2).map((opt) => (
              <Pressable
                key={opt.value}
                style={[
                  styles.chip,
                  defaults.svolgimento === opt.value && styles.chipActive,
                ]}
                onPress={() =>
                  setDefaults((p) => ({ ...p, svolgimento: opt.value as any }))
                }
              >
                <Text
                  style={[
                    styles.chipText,
                    defaults.svolgimento === opt.value && styles.chipTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Misure d&apos;Ordine</Text>
          <View style={styles.chipWrap}>
            {ORDINE_OPTIONS.map((opt) => (
              <Pressable
                key={opt.value}
                style={[
                  styles.chip,
                  defaults.misureOrdine === opt.value && styles.chipActive,
                ]}
                onPress={() =>
                  setDefaults((p) => ({ ...p, misureOrdine: opt.value as any }))
                }
              >
                <Text
                  style={[
                    styles.chipText,
                    defaults.misureOrdine === opt.value && styles.chipTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Ambulanza</Text>
          <View style={styles.chipWrap}>
            {AMBULANZA_OPTIONS.map((opt) => (
              <Pressable
                key={opt.value}
                style={[
                  styles.chip,
                  defaults.ambulanza === opt.value && styles.chipActive,
                ]}
                onPress={() =>
                  setDefaults((p) => ({ ...p, ambulanza: opt.value as any }))
                }
              >
                <Text
                  style={[
                    styles.chipText,
                    defaults.ambulanza === opt.value && styles.chipTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.securityNote}>
            referto-s4y-open usa solo endpoint OpenRouter :free (0 €) senza API
            key Google. Chiave e credenziali restano cifrate nel Keychain iOS e
            l&apos;app non clicca mai &quot;Invia al G.S.&quot;.
          </Text>

          <Pressable
            style={[
              styles.saveBtn,
              (isLoading || isSaving) && styles.saveBtnDisabled,
            ]}
            disabled={isLoading || isSaving}
            onPress={handleSave}
          >
            <Text style={styles.saveBtnText}>
              {isLoading
                ? 'Caricamento...'
                : isSaving
                ? 'Salvataggio...'
                : 'Salva Impostazioni'}
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F6F7FB' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  title: { fontSize: 17, fontWeight: '700', color: '#111827' },
  closeBtn: { fontSize: 16, color: '#1D4ED8', fontWeight: '600' },
  body: { padding: 16, gap: 10, paddingBottom: 32 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 8,
  },
  sectionTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#1E3A8A',
    marginTop: 6,
  },
  savedBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  savedBadgeText: { color: '#166534', fontSize: 12, fontWeight: '700' },
  hint: { fontSize: 13, color: '#6B7280' },
  linkBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 2,
  },
  linkBtnText: {
    color: '#065F46',
    fontSize: 13,
    fontWeight: '700',
  },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginTop: 8 },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  secretRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  secretInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  toggleBtn: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  toggleBtnText: { color: '#1D4ED8', fontSize: 13, fontWeight: '700' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  chipActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  chipText: { fontSize: 13, color: '#374151', fontWeight: '500' },
  chipTextActive: { color: '#FFFFFF' },
  securityNote: {
    marginTop: 14,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    color: '#1E40AF',
    fontSize: 13,
  },
  saveBtn: {
    marginTop: 16,
    backgroundColor: '#1D4ED8',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveBtnDisabled: { backgroundColor: '#93C5FD' },
  saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
