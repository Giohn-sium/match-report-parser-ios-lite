import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  PdfRasterizerHandle,
  PdfRasterizerWebView,
} from './src/components/PdfRasterizerWebView';
import { SettingsModal } from './src/components/SettingsModal';
import { ReviewScreen } from './src/screens/ReviewScreen';
import { SinfoniaWebViewScreen } from './src/screens/SinfoniaWebViewScreen';
import { UploadScreen } from './src/screens/UploadScreen';
import { extractRefertoWithOpenRouter } from './src/services/openRouterExtractor';
import {
  DEFAULT_APP_PREFERENCES,
  getAppDefaults,
  getOpenRouterApiKey,
  getSinfoniaCredentials,
} from './src/services/secureSettings';
import {
  AppDefaults,
  DocSlotKey,
  RefertoData,
  UploadedDoc,
} from './src/types/referto';

type Step = 'upload' | 'review' | 'sinfonia';

const SLOT_ORDER: DocSlotKey[] = [
  'mod2',
  'distintaCasa',
  'distintaFuori',
  'taccuino',
];

export default function App() {
  const pdfRasterizerRef = useRef<PdfRasterizerHandle>(null);

  const [step, setStep] = useState<Step>('upload');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsVersion, setSettingsVersion] = useState(0);
  const [hasOpenRouterKey, setHasOpenRouterKey] = useState(false);
  const [defaults, setDefaults] = useState<AppDefaults>(DEFAULT_APP_PREFERENCES);
  const [isExtracting, setIsExtracting] = useState(false);
  const [progressStatus, setProgressStatus] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);

  const [docs, setDocs] = useState<Record<DocSlotKey, UploadedDoc | null>>({
    mod2: null,
    distintaCasa: null,
    distintaFuori: null,
    taccuino: null,
  });

  const [refertoData, setRefertoData] = useState<RefertoData | null>(null);

  useEffect(() => {
    (async () => {
      const [defs, , orKey] = await Promise.all([
        getAppDefaults(),
        getSinfoniaCredentials(),
        getOpenRouterApiKey(),
      ]);
      setDefaults(defs);
      setHasOpenRouterKey(Boolean(orKey.trim()));
    })();
  }, []);

  const handleExtract = async () => {
    if (!docs.mod2 || !docs.distintaCasa || !docs.distintaFuori || !docs.taccuino) {
      Alert.alert(
        'Documenti mancanti',
        'Carica tutti e 4 i file (Mod. 2, Distinta Casa, Distinta Fuori, Taccuino).'
      );
      return;
    }

    const apiKey = (await getOpenRouterApiKey()).trim();
    if (!apiKey) {
      Alert.alert(
        'Chiave OpenRouter mancante',
        'Inserisci la tua chiave gratuita OpenRouter nelle Impostazioni (0 €, nessuna carta richiesta).'
      );
      setSettingsOpen(true);
      return;
    }

    try {
      setIsExtracting(true);
      setProgressPercent(5);
      setProgressStatus('Preparazione documenti...');

      const visionDocs: Record<DocSlotKey, UploadedDoc | null> = {
        mod2: docs.mod2,
        distintaCasa: docs.distintaCasa,
        distintaFuori: docs.distintaFuori,
        taccuino: docs.taccuino,
      };

      const pdfSlots = SLOT_ORDER.filter(
        (slot) => visionDocs[slot]?.mimeType === 'application/pdf'
      );

      for (let i = 0; i < pdfSlots.length; i++) {
        const slot = pdfSlots[i];
        const orig = visionDocs[slot];
        if (!orig) continue;
        setProgressStatus(`Conversione PDF (${orig.name})...`);
        setProgressPercent(8 + Math.round(((i + 1) / Math.max(1, pdfSlots.length)) * 12));
        if (!pdfRasterizerRef.current) {
          throw new Error('Convertitore PDF non pronto: riprova tra un attimo.');
        }
        const jpegBase64 = await pdfRasterizerRef.current.rasterizePdfToJpeg(
          orig.base64
        );
        visionDocs[slot] = {
          ...orig,
          mimeType: 'image/jpeg',
          base64: jpegBase64,
        };
      }

      setProgressStatus('Invio ai modelli Vision gratuiti OpenRouter...');
      setProgressPercent(22);

      const extracted = await extractRefertoWithOpenRouter(
        apiKey,
        visionDocs,
        defaults,
        (st, pct) => {
          setProgressStatus(st);
          setProgressPercent(pct);
        }
      );

      setRefertoData(extracted);
      setStep('review');
    } catch (err: any) {
      Alert.alert(
        'Errore estrazione OpenRouter',
        err?.message ?? 'Impossibile estrarre i dati con OpenRouter Vision.'
      );
    } finally {
      setIsExtracting(false);
    }
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe}>
        <StatusBar style="dark" />

        {/* Persistent hidden PDF-to-JPEG converter */}
        <PdfRasterizerWebView ref={pdfRasterizerRef} />

        <View style={styles.topBar}>
          <View>
            <Text style={styles.appTitle}>referto-s4y-open</Text>
            <Text style={styles.stepSubtitle}>
              {step === 'upload'
                ? 'Passo 1/3 • Carica Foto o PDF (OpenRouter Vision)'
                : step === 'review'
                ? 'Passo 2/3 • Verifica Dati'
                : 'Passo 3/3 • Compila Bozza su Sinfonia4You'}
            </Text>
          </View>
          <Pressable
            style={styles.settingsBtn}
            onPress={() => setSettingsOpen(true)}
          >
            <Text style={styles.settingsBtnText}>Impostazioni</Text>
          </Pressable>
        </View>

        {step === 'upload' && (
          <UploadScreen
            docs={docs}
            onChangeDoc={(slot, doc) =>
              setDocs((prev) => ({ ...prev, [slot]: doc }))
            }
            onExtract={handleExtract}
            isExtracting={isExtracting}
            progressStatus={progressStatus}
            progressPercent={progressPercent}
            hasOpenRouterKey={hasOpenRouterKey}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {step === 'review' && refertoData && (
          <ReviewScreen
            data={refertoData}
            onChange={setRefertoData}
            onBack={() => setStep('upload')}
            onProceedToSinfonia={() => setStep('sinfonia')}
          />
        )}

        {step === 'sinfonia' && refertoData && (
          <SinfoniaWebViewScreen
            data={refertoData}
            docs={docs}
            settingsVersion={settingsVersion}
            onBack={() => setStep('review')}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        <SettingsModal
          visible={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onSaved={(newDefaults, _hasCreds, orKeyOk) => {
            setDefaults(newDefaults);
            setHasOpenRouterKey(orKeyOk);
            setSettingsVersion((v) => v + 1);
          }}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F6F7FB' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  appTitle: { fontSize: 18, fontWeight: '800', color: '#065F46' },
  stepSubtitle: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  settingsBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
  },
  settingsBtnText: { color: '#065F46', fontWeight: '700', fontSize: 13 },
});
