import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  WebView,
  WebViewMessageEvent,
  WebViewNavigation,
} from 'react-native-webview';
import { SINFONIA_URLS } from '../constants/sinfoniaSchema';
import { getSinfoniaCredentials } from '../services/secureSettings';
import {
  buildAttachmentPayloads,
  buildSinfoniaInjectionScript,
} from '../services/sinfoniaAutomation';
import {
  AutomationLogEntry,
  DocSlotKey,
  RefertoData,
  SinfoniaCredentials,
  UploadedDoc,
} from '../types/referto';

type AutomationPhase =
  | 'idle'
  | 'login'
  | 'navigating'
  | 'opening_match'
  | 'compiling'
  | 'done'
  | 'paused';

interface Props {
  data: RefertoData;
  docs: Record<DocSlotKey, UploadedDoc | null>;
  settingsVersion: number;
  onBack: () => void;
  onOpenSettings: () => void;
}

export const SinfoniaWebViewScreen: React.FC<Props> = ({
  data,
  docs,
  settingsVersion,
  onBack,
  onOpenSettings,
}) => {
  const webViewRef = useRef<WebView<{}>>(null);
  const credsRef = useRef<SinfoniaCredentials>({ username: '', password: '' });
  const autoModeRef = useRef<boolean>(false);
  const resumeAfterManualLoginRef = useRef<boolean>(false);
  const loginAttemptedRef = useRef<boolean>(false);
  const redirectAttemptsRef = useRef<number>(0);
  const matchOpenedRef = useRef<boolean>(false);
  const compileStartedRef = useRef<boolean>(false);
  const hasLoadedOnceRef = useRef<boolean>(false);
  const shownMissingCredsNoticeRef = useRef<boolean>(false);
  const stepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phaseRef = useRef<AutomationPhase>('idle');

  const [currentUrl, setCurrentUrl] = useState<string>(SINFONIA_URLS.gestioneReferti);
  const [hasCreds, setHasCreds] = useState<boolean>(false);
  const [autoMode, setAutoMode] = useState<boolean>(false);
  const [phase, setPhaseState] = useState<AutomationPhase>('idle');
  const [logs, setLogs] = useState<AutomationLogEntry[]>([]);
  const [showLogs, setShowLogs] = useState<boolean>(false);

  const setPhase = useCallback((next: AutomationPhase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const pushLog = useCallback(
    (level: AutomationLogEntry['level'], message: string) => {
      setLogs((prev) => [
        {
          id: `${Date.now()}_${Math.random()}`,
          timestamp: new Date().toLocaleTimeString(),
          level,
          message,
        },
        ...prev,
      ]);
    },
    []
  );

  const clearPendingStep = useCallback(() => {
    if (stepTimerRef.current) {
      clearTimeout(stepTimerRef.current);
      stepTimerRef.current = null;
    }
  }, []);

  const runStepOnCurrentPage = useCallback(() => {
    if (!webViewRef.current) return;

    if (redirectAttemptsRef.current > 4) {
      autoModeRef.current = false;
      setAutoMode(false);
      resumeAfterManualLoginRef.current = false;
      setPhase('paused');
      pushLog(
        'error',
        'Troppi reindirizzamenti consecutivi su Sinfonia4You: automazione fermata.'
      );
      Alert.alert(
        'Automazione interrotta',
        'Impossibile raggiungere Gestione Referti dopo più tentativi. Completa la navigazione manualmente e poi premi "Compila Bozza".'
      );
      return;
    }

    const attachments = buildAttachmentPayloads(docs);
    const script = buildSinfoniaInjectionScript(data, attachments, {
      credentials: credsRef.current,
      loginAlreadyAttempted: loginAttemptedRef.current,
      matchAlreadyOpened: matchOpenedRef.current,
      compileAlreadyStarted: compileStartedRef.current,
    });
    webViewRef.current.injectJavaScript(script);
  }, [data, docs, pushLog, setPhase]);

  const scheduleStep = useCallback(
    (delayMs = 450) => {
      clearPendingStep();
      stepTimerRef.current = setTimeout(() => {
        stepTimerRef.current = null;
        runStepOnCurrentPage();
      }, delayMs);
    },
    [clearPendingStep, runStepOnCurrentPage]
  );

  useEffect(() => {
    return () => {
      clearPendingStep();
    };
  }, [clearPendingStep]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const creds = await getSinfoniaCredentials();
      if (cancelled) return;

      credsRef.current = creds;
      const present = Boolean(creds.username.trim() && creds.password.trim());
      setHasCreds(present);

      if (present) {
        if (phaseRef.current !== 'done') {
          autoModeRef.current = true;
          setAutoMode(true);
          loginAttemptedRef.current = false;
          if (hasLoadedOnceRef.current) {
            scheduleStep(300);
          }
        }
      } else {
        autoModeRef.current = false;
        setAutoMode(false);
        resumeAfterManualLoginRef.current = true;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [settingsVersion, scheduleStep, setPhase]);

  const handleStartManualAuto = () => {
    clearPendingStep();
    loginAttemptedRef.current = false;
    redirectAttemptsRef.current = 0;
    matchOpenedRef.current = false;
    compileStartedRef.current = false;
    autoModeRef.current = true;
    setAutoMode(true);
    setShowLogs(true);
    setPhase(currentUrl.includes('/nuovo_inserimento/') ? 'compiling' : 'idle');
    pushLog('info', 'Avvio sequenza automatica su Sinfonia4You...');
    runStepOnCurrentPage();
  };

  const handleStopAutomation = () => {
    clearPendingStep();
    autoModeRef.current = false;
    setAutoMode(false);
    resumeAfterManualLoginRef.current = false;
    setPhase('idle');
    pushLog('warn', 'Automazione fermata manualmente.');
  };

  const handleLoadEnd = () => {
    hasLoadedOnceRef.current = true;
    clearPendingStep();
    if (autoModeRef.current || resumeAfterManualLoginRef.current) {
      scheduleStep(450);
    }
  };

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data);
      if (payload.type === 'log') {
        pushLog(payload.level ?? 'info', payload.message ?? '');
      } else if (payload.type === 'phase') {
        const nextPhase = payload.phase as AutomationPhase;
        setPhase(nextPhase);
        if (nextPhase === 'login') {
          loginAttemptedRef.current = true;
        } else if (nextPhase === 'navigating') {
          redirectAttemptsRef.current += 1;
          autoModeRef.current = true;
          setAutoMode(true);
        } else if (nextPhase === 'opening_match') {
          matchOpenedRef.current = true;
        } else if (nextPhase === 'compiling') {
          compileStartedRef.current = true;
        }
      } else if (payload.type === 'need_credentials') {
        setPhase('paused');
        autoModeRef.current = false;
        setAutoMode(false);
        resumeAfterManualLoginRef.current = true;
        if (!shownMissingCredsNoticeRef.current) {
          shownMissingCredsNoticeRef.current = true;
          pushLog('warn', payload.message ?? 'Credenziali Sinfonia4You mancanti.');
        }
      } else if (payload.type === 'need_user') {
        setPhase('paused');
        autoModeRef.current = false;
        setAutoMode(false);
        resumeAfterManualLoginRef.current = true;
        pushLog('warn', payload.message ?? 'Intervento manuale richiesto.');
        Alert.alert('Intervento richiesto', payload.message ?? '');
      } else if (payload.type === 'done') {
        autoModeRef.current = false;
        setAutoMode(false);
        resumeAfterManualLoginRef.current = false;
        setPhase(payload.ok ? 'done' : 'idle');
        pushLog(payload.ok ? 'success' : 'error', payload.message ?? '');
        Alert.alert(
          payload.ok ? 'Operazione completata' : 'Attenzione',
          payload.message ?? ''
        );
      }
    } catch {
      // ignore non-JSON messages
    }
  };

  const isEditorPage = currentUrl.includes('/nuovo_inserimento/');

  const statusText = (() => {
    switch (phase) {
      case 'login':
        return 'Accesso automatico a Sinfonia4You in corso...';
      case 'navigating':
        return 'Apertura automatica sezione Gestione Referti...';
      case 'opening_match':
        return 'Gara trovata: apertura editor referto in corso...';
      case 'compiling':
        return 'Compilazione schede 1-9, allegati e Salva Tutto...';
      case 'done':
        return 'Bozza salvata con "Salva Tutto"! Controlla i dati e premi tu "Invia al G.S."';
      case 'paused':
        return 'In attesa di accesso manuale (o salva le credenziali in Impostazioni).';
      default:
        return '1) Accedi (o salva credenziali) · 2) Apertura e compilazione automatica · 3) Premi tu "Invia al G.S."';
    }
  })();

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <Pressable style={styles.smallBtn} onPress={onBack}>
          <Text style={styles.smallBtnText}>← Revisione</Text>
        </Pressable>

        {autoMode ? (
          <Pressable style={styles.stopBtn} onPress={handleStopAutomation}>
            <Text style={styles.compileBtnText}>Ferma</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.compileBtn} onPress={handleStartManualAuto}>
            <Text style={styles.compileBtnText}>
              {isEditorPage ? 'Compila Bozza' : 'Avvia Automatico'}
            </Text>
          </Pressable>
        )}

        <Pressable
          style={styles.smallBtn}
          onPress={() => setShowLogs((v) => !v)}
        >
          <Text style={styles.smallBtnText}>Log ({logs.length})</Text>
        </Pressable>
      </View>

      {!hasCreds && (
        <Pressable style={styles.credsBanner} onPress={onOpenSettings}>
          <Text style={styles.credsBannerText}>
            Credenziali Sinfonia4You non salvate — Tocca qui per inserirle in
            Impostazioni (oppure accedi manualmente qui sotto)
          </Text>
        </Pressable>
      )}

      <View
        style={[
          styles.safetyBanner,
          phase === 'done' && styles.safetyBannerDone,
        ]}
      >
        <Text
          style={[
            styles.safetyText,
            phase === 'done' && styles.safetyTextDone,
          ]}
        >
          {statusText}
        </Text>
      </View>

      {showLogs && logs.length > 0 && (
        <ScrollView style={styles.logDrawer}>
          {logs.map((l) => (
            <Text
              key={l.id}
              style={[
                styles.logLine,
                l.level === 'error' && styles.logErr,
                l.level === 'warn' && styles.logWarn,
                l.level === 'success' && styles.logOk,
              ]}
            >
              [{l.timestamp}] {l.message}
            </Text>
          ))}
        </ScrollView>
      )}

      <WebView<{}>
        ref={webViewRef}
        source={{ uri: SINFONIA_URLS.gestioneReferti }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        sharedCookiesEnabled
        onNavigationStateChange={(nav: WebViewNavigation) => setCurrentUrl(nav.url)}
        onLoadEnd={handleLoadEnd}
        onMessage={handleMessage}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#F3F4F6',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    gap: 8,
  },
  smallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  smallBtnText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  compileBtn: {
    flex: 1,
    backgroundColor: '#16A34A',
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  stopBtn: {
    flex: 1,
    backgroundColor: '#DC2626',
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  compileBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  credsBanner: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#FCD34D',
  },
  credsBannerText: {
    fontSize: 11.5,
    color: '#92400E',
    fontWeight: '700',
  },
  safetyBanner: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#DBEAFE',
  },
  safetyBannerDone: {
    backgroundColor: '#DCFCE7',
    borderBottomColor: '#86EFAC',
  },
  safetyText: { fontSize: 11, color: '#1E40AF', fontWeight: '600' },
  safetyTextDone: { color: '#166534' },
  logDrawer: {
    maxHeight: 130,
    backgroundColor: '#111827',
    padding: 8,
  },
  logLine: { color: '#E5E7EB', fontSize: 11, marginBottom: 3 },
  logOk: { color: '#4ADE80' },
  logWarn: { color: '#FACC15' },
  logErr: { color: '#F87171' },
  webview: { flex: 1 },
});
