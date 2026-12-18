import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  DIRIGENTI_ROLES,
  MOTIVI_BY_CATEGORY,
} from '../constants/sinfoniaSchema';
import {
  CaptainRole,
  DisciplinaryCategory,
  DisciplinaryEntry,
  DocSlotKey,
  DocTypeCode,
  GoalEntry,
  InvolvedPlayer,
  InvolvedStaff,
  RefertoData,
  SubstitutionEntry,
  TeamSide,
} from '../types/referto';

interface Props {
  data: RefertoData;
  onChange: (next: RefertoData) => void;
  onBack: () => void;
  onProceedToSinfonia: () => void;
}

const ALTRO_DOC_OPTIONS: { code: DocTypeCode; label: string }[] = [
  { code: '2', label: 'Patente' },
  { code: '3', label: 'Passap.' },
  { code: '4', label: 'Foto Aut.' },
  { code: '6', label: 'Con. Pers.' },
  { code: '7', label: 'Altro' },
];

const DISC_CATEGORIES: { key: DisciplinaryCategory; label: string }[] = [
  { key: 'AMMONIZIONE_CALCIATORI', label: 'Amm. Calc.' },
  { key: 'ESPULSIONE_CALCIATORI', label: 'Esp. Calc.' },
  { key: 'AMMONIZIONE_DIRIGENTI', label: 'Amm. Dir.' },
  { key: 'ESPULSIONE_DIRIGENTI', label: 'Esp. Dir.' },
];

const QUICK_STAFF_ROLES: { code: string; short: string; label: string }[] = [
  { code: '3', short: 'Dir. Resp.', label: 'Dirigente Responsabile' },
  { code: '8', short: 'Ass. Parte', label: 'Assistente di Parte' },
  { code: '5', short: 'Allenatore', label: 'Allenatore' },
  { code: '6', short: 'Massagg.', label: 'Massaggiatore' },
];

const OCR_TABS: { key: DocSlotKey; label: string }[] = [
  { key: 'mod2', label: 'Mod. 2' },
  { key: 'distintaCasa', label: 'Casa' },
  { key: 'distintaFuori', label: 'Fuori' },
  { key: 'taccuino', label: 'Taccuino' },
];

const makeId = (prefix: string) =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

interface DocTypeSelectorProps {
  docType: DocTypeCode;
  onSelect: (code: DocTypeCode) => void;
}

const DocTypeSelector: React.FC<DocTypeSelectorProps> = ({
  docType,
  onSelect,
}) => (
  <>
    <View style={[styles.rowBetween, { marginTop: 4, flexWrap: 'wrap' }]}>
      <Text style={styles.miniLabel}>Tipo Doc.</Text>
      <View style={styles.chipRow}>
        <Pressable
          style={[styles.miniChip, docType === '1' && styles.miniChipActive]}
          onPress={() => onSelect('1')}
        >
          <Text
            style={[
              styles.miniChipText,
              docType === '1' && styles.miniChipTextActive,
            ]}
          >
            C.I.
          </Text>
        </Pressable>
        <Pressable
          style={[styles.miniChip, docType === '5' && styles.miniChipActive]}
          onPress={() => onSelect('5')}
        >
          <Text
            style={[
              styles.miniChipText,
              docType === '5' && styles.miniChipTextActive,
            ]}
          >
            Tess.
          </Text>
        </Pressable>
        <Pressable
          style={[
            styles.miniChip,
            docType !== '1' && docType !== '5' && styles.miniChipActive,
          ]}
          onPress={() => onSelect('7')}
        >
          <Text
            style={[
              styles.miniChipText,
              docType !== '1' && docType !== '5' && styles.miniChipTextActive,
            ]}
          >
            Altro
          </Text>
        </Pressable>
      </View>
    </View>
    {docType !== '1' && docType !== '5' && (
      <View style={[styles.chipRow, { flexWrap: 'wrap', marginTop: 2 }]}>
        {ALTRO_DOC_OPTIONS.map((opt) => (
          <Pressable
            key={opt.code}
            style={[
              styles.miniChip,
              docType === opt.code && styles.miniChipActive,
            ]}
            onPress={() => onSelect(opt.code)}
          >
            <Text
              style={[
                styles.miniChipText,
                docType === opt.code && styles.miniChipTextActive,
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        ))}
      </View>
    )}
  </>
);

export const ReviewScreen: React.FC<Props> = ({
  data,
  onChange,
  onBack,
  onProceedToSinfonia,
}) => {
  const [listeFilter, setListeFilter] = useState<'all' | 'casa' | 'fuori'>('all');
  const [motivoPickerId, setMotivoPickerId] = useState<string | null>(null);
  const [rolePickerId, setRolePickerId] = useState<string | null>(null);
  const [showOcrModal, setShowOcrModal] = useState(false);
  const [ocrTab, setOcrTab] = useState<DocSlotKey>('mod2');
  const [rosterPickerKind, setRosterPickerKind] = useState<'player' | 'staff' | null>(null);

  const missingExpulsionDesc = data.disciplinary.some(
    (d) => d.needsDescription && !d.description.trim()
  );

  const playerGroupOrder = (p: InvolvedPlayer) => {
    if (p.team === 'casa' && p.roleType === 'titolare') return 0;
    if (p.team === 'casa' && p.roleType === 'riserva') return 1;
    if (p.team === 'fuori' && p.roleType === 'titolare') return 2;
    return 3;
  };

  const sortedFilteredPlayers = [...data.players]
    .filter((p) => (listeFilter === 'all' ? true : p.team === listeFilter))
    .sort((a, b) => {
      const grp = playerGroupOrder(a) - playerGroupOrder(b);
      if (grp !== 0) return grp;
      const numA = parseInt(a.shirtNumber, 10) || 999;
      const numB = parseInt(b.shirtNumber, 10) || 999;
      return numA - numB;
    });

  const syncScoreFromGoals = (goals: GoalEntry[]) => ({
    ...data.match,
    risultatoCasa: goals.filter((g) => g.team === 'casa').length,
    risultatoFuori: goals.filter((g) => g.team === 'fuori').length,
  });

  const findRosterPlayer = (team: TeamSide, shirtNum: string) =>
    (data.rosterPlayers ?? []).find(
      (p) => p.team === team && p.shirtNumber === shirtNum
    );

  const withAutoAddedPlayer = (
    currentPlayers: InvolvedPlayer[],
    rosterMatch: InvolvedPlayer | undefined
  ): InvolvedPlayer[] => {
    if (!rosterMatch) return currentPlayers;
    const exists = currentPlayers.some(
      (p) =>
        p.team === rosterMatch.team &&
        p.shirtNumber === rosterMatch.shirtNumber
    );
    if (exists) return currentPlayers;
    return [...currentPlayers, { ...rosterMatch, id: makeId('ply') }];
  };

  // Players CRUD
  const updatePlayer = (id: string, patch: Partial<InvolvedPlayer>) => {
    onChange({
      ...data,
      players: data.players.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  };
  const addPlayer = () => {
    const newPlayer: InvolvedPlayer = {
      id: makeId('ply'),
      team: listeFilter === 'fuori' ? 'fuori' : 'casa',
      roleType: 'titolare',
      shirtNumber: '',
      surname: '',
      name: '',
      birthDate: '',
      captainRole: '',
      docType: '1',
      docNumber: '',
    };
    onChange({ ...data, players: [...data.players, newPlayer] });
  };
  const removePlayer = (id: string) => {
    onChange({
      ...data,
      players: data.players.filter((p) => p.id !== id),
    });
  };

  // Staff CRUD
  const updateStaff = (id: string, patch: Partial<InvolvedStaff>) => {
    onChange({
      ...data,
      staff: data.staff.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };
  const addStaff = () => {
    const newStaff: InvolvedStaff = {
      id: makeId('stf'),
      team: 'casa',
      roleCode: '3',
      roleLabel: 'Dirigente Responsabile',
      surname: '',
      name: '',
      birthDate: '',
      docType: '5',
      docNumber: '',
    };
    onChange({ ...data, staff: [...data.staff, newStaff] });
  };
  const removeStaff = (id: string) => {
    onChange({
      ...data,
      staff: data.staff.filter((s) => s.id !== id),
    });
  };

  // Goals CRUD
  const updateGoal = (id: string, patch: Partial<GoalEntry>) => {
    const nextGoals = data.goals.map((g) =>
      g.id === id ? { ...g, ...patch } : g
    );
    onChange({
      ...data,
      goals: nextGoals,
      match: syncScoreFromGoals(nextGoals),
    });
  };
  const addGoal = () => {
    const nextGoals: GoalEntry[] = [
      ...data.goals,
      {
        id: makeId('gol'),
        team: 'casa',
        half: '1',
        minute: 1,
        isPenalty: false,
      },
    ];
    onChange({
      ...data,
      goals: nextGoals,
      match: syncScoreFromGoals(nextGoals),
    });
  };
  const removeGoal = (id: string) => {
    const nextGoals = data.goals.filter((g) => g.id !== id);
    onChange({
      ...data,
      goals: nextGoals,
      match: syncScoreFromGoals(nextGoals),
    });
  };

  // Disciplinary CRUD
  const updateDisc = (id: string, patch: Partial<DisciplinaryEntry>) => {
    onChange({
      ...data,
      disciplinary: data.disciplinary.map((d) =>
        d.id === id ? { ...d, ...patch } : d
      ),
    });
  };
  const updateDiscShirtNumber = (d: DisciplinaryEntry, rawNum: string) => {
    const cleanNum = rawNum.replace(/[^0-9]/g, '');
    const isPlayerCat =
      d.category === 'AMMONIZIONE_CALCIATORI' ||
      d.category === 'ESPULSIONE_CALCIATORI';
    const matched = isPlayerCat ? findRosterPlayer(d.team, cleanNum) : undefined;
    const nextDisc = data.disciplinary.map((item) =>
      item.id === d.id
        ? {
            ...item,
            shirtNumber: cleanNum,
            personFullName: matched
              ? `${matched.surname} ${matched.name}`.trim()
              : item.personFullName,
            lowConfidence: false,
          }
        : item
    );
    onChange({
      ...data,
      disciplinary: nextDisc,
      players: withAutoAddedPlayer(data.players, matched),
    });
  };
  const changeDiscCategory = (id: string, category: DisciplinaryCategory) => {
    const isExp =
      category === 'ESPULSIONE_CALCIATORI' ||
      category === 'ESPULSIONE_DIRIGENTI';
    const firstMotivo = MOTIVI_BY_CATEGORY[category][0]?.value ?? '';
    updateDisc(id, {
      category,
      motivoCode: firstMotivo,
      needsDescription: isExp,
    });
  };
  const addDisc = () => {
    const newDisc: DisciplinaryEntry = {
      id: makeId('disc'),
      category: 'AMMONIZIONE_CALCIATORI',
      team: 'casa',
      half: '1',
      minute: 1,
      shirtNumber: '',
      personFullName: '',
      taccuinoAbbr: '',
      motivoCode: MOTIVI_BY_CATEGORY.AMMONIZIONE_CALCIATORI[0]?.value ?? '2',
      description: '',
      needsDescription: false,
    };
    onChange({ ...data, disciplinary: [...data.disciplinary, newDisc] });
  };
  const removeDisc = (id: string) => {
    onChange({
      ...data,
      disciplinary: data.disciplinary.filter((d) => d.id !== id),
    });
  };

  // Substitutions CRUD
  const updateSub = (id: string, patch: Partial<SubstitutionEntry>) => {
    onChange({
      ...data,
      substitutions: data.substitutions.map((s) =>
        s.id === id ? { ...s, ...patch } : s
      ),
    });
  };
  const updateSubShirtNumber = (
    s: SubstitutionEntry,
    field: 'outShirtNumber' | 'inShirtNumber',
    rawNum: string
  ) => {
    const cleanNum = rawNum.replace(/[^0-9]/g, '');
    const matched = findRosterPlayer(s.team, cleanNum);
    const nextSubs = data.substitutions.map((item) => {
      if (item.id !== s.id) return item;
      if (field === 'outShirtNumber') {
        return {
          ...item,
          outShirtNumber: cleanNum,
          outName: matched ? matched.surname : item.outName,
          lowConfidence: false,
        };
      }
      return {
        ...item,
        inShirtNumber: cleanNum,
        inName: matched ? matched.surname : item.inName,
        lowConfidence: false,
      };
    });
    onChange({
      ...data,
      substitutions: nextSubs,
      players: withAutoAddedPlayer(data.players, matched),
    });
  };
  const addSub = () => {
    const newSub: SubstitutionEntry = {
      id: makeId('sub'),
      team: 'casa',
      half: '2',
      minute: 1,
      outShirtNumber: '',
      outName: '',
      inShirtNumber: '',
      inName: '',
    };
    onChange({ ...data, substitutions: [...data.substitutions, newSub] });
  };
  const removeSub = (id: string) => {
    onChange({
      ...data,
      substitutions: data.substitutions.filter((s) => s.id !== id),
    });
  };

  const handleProceed = () => {
    if (missingExpulsionDesc) {
      Alert.alert(
        'Descrizione espulsione mancante',
        'Scrivi la motivazione / descrizione dei fatti per tutte le espulsioni evidenziate in arancione prima di compilare Sinfonia4You.'
      );
      return;
    }
    onProceedToSinfonia();
  };

  const getMotivoLabel = (d: DisciplinaryEntry) => {
    const list = MOTIVI_BY_CATEGORY[d.category] ?? [];
    return (
      list.find((m) => m.value === d.motivoCode)?.label ??
      `Codice ${d.motivoCode}`
    );
  };

  const activeMotivoEntry = data.disciplinary.find(
    (d) => d.id === motivoPickerId
  );
  const activeRoleStaff = data.staff.find((s) => s.id === rolePickerId);

  const availableRosterPlayers = (data.rosterPlayers ?? []).filter(
    (rp) =>
      !data.players.some(
        (p) => p.team === rp.team && p.shirtNumber === rp.shirtNumber
      )
  );
  const availableRosterStaff = (data.rosterStaff ?? []).filter(
    (rs) =>
      !data.staff.some(
        (s) =>
          s.team === rs.team &&
          s.surname === rs.surname &&
          s.roleCode === rs.roleCode
      )
  );

  const renderTeamToggle = (
    team: TeamSide,
    onSelect: (t: TeamSide) => void
  ) => (
    <View style={styles.chipRow}>
      {(['casa', 'fuori'] as const).map((t) => (
        <Pressable
          key={t}
          style={[styles.miniChip, team === t && styles.miniChipActive]}
          onPress={() => onSelect(t)}
        >
          <Text
            style={[
              styles.miniChipText,
              team === t && styles.miniChipTextActive,
            ]}
          >
            {t.toUpperCase()}
          </Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <>
      <ScrollView contentContainerStyle={styles.container}>
        {data.warnings.length > 0 && (
          <View style={styles.warnBox}>
            <Text style={styles.warnTitle}>Controlli richiesti</Text>
            {data.warnings.map((w, idx) => (
              <Text key={idx} style={styles.warnItem}>
                • {w}
              </Text>
            ))}
          </View>
        )}

        {data.rawOcrText && (
          <Pressable
            style={styles.ocrInspectBtn}
            onPress={() => setShowOcrModal(true)}
          >
            <Text style={styles.ocrInspectBtnText}>
              Vedi Testo OCR Letto (Mod. 2 / Distinte / Taccuino)
            </Text>
          </Pressable>
        )}

        {/* Match Header (no Add/Delete, editable for quick OCR corrections) */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Gara & Risultato</Text>
          <Text style={styles.matchLine}>
            {data.match.campionato} {data.match.girone} • {data.match.dataGara}
          </Text>
          <View style={styles.rowGap}>
            <View style={{ flex: 1 }}>
              <Text style={styles.miniLabel}>Casa</Text>
              <TextInput
                style={styles.input}
                value={data.match.squadraCasa}
                onChangeText={(txt) =>
                  onChange({
                    ...data,
                    match: { ...data.match, squadraCasa: txt },
                  })
                }
              />
            </View>
            <View style={styles.numCol}>
              <Text style={styles.miniLabel}>Gol C</Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                value={String(data.match.risultatoCasa)}
                onChangeText={(txt) =>
                  onChange({
                    ...data,
                    match: {
                      ...data.match,
                      risultatoCasa: parseInt(txt || '0', 10) || 0,
                    },
                  })
                }
              />
            </View>
          </View>
          <View style={styles.rowGap}>
            <View style={{ flex: 1 }}>
              <Text style={styles.miniLabel}>Fuori</Text>
              <TextInput
                style={styles.input}
                value={data.match.squadraFuori}
                onChangeText={(txt) =>
                  onChange({
                    ...data,
                    match: { ...data.match, squadraFuori: txt },
                  })
                }
              />
            </View>
            <View style={styles.numCol}>
              <Text style={styles.miniLabel}>Gol F</Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                value={String(data.match.risultatoFuori)}
                onChangeText={(txt) =>
                  onChange({
                    ...data,
                    match: {
                      ...data.match,
                      risultatoFuori: parseInt(txt || '0', 10) || 0,
                    },
                  })
                }
              />
            </View>
          </View>
        </View>

        {/* Duration (no Add/Delete) */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Durata & Recuperi (minuti)</Text>
          <View style={styles.row3}>
            <View style={styles.col}>
              <Text style={styles.miniLabel}>Rec. 1°T</Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                value={String(data.duration.recupero1Min)}
                onChangeText={(t) =>
                  onChange({
                    ...data,
                    duration: {
                      ...data.duration,
                      recupero1Min: parseInt(t || '0', 10) || 0,
                    },
                  })
                }
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.miniLabel}>Intervallo</Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                value={String(data.duration.intervalloMin)}
                onChangeText={(t) =>
                  onChange({
                    ...data,
                    duration: {
                      ...data.duration,
                      intervalloMin: parseInt(t || '0', 10) || 0,
                    },
                  })
                }
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.miniLabel}>Rec. 2°T</Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                value={String(data.duration.recupero2Min)}
                onChangeText={(t) =>
                  onChange({
                    ...data,
                    duration: {
                      ...data.duration,
                      recupero2Min: parseInt(t || '0', 10) || 0,
                    },
                  })
                }
              />
            </View>
          </View>
        </View>

        {/* Goals */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Reti ({data.goals.length})</Text>
          {data.goals.map((g) => (
            <View key={g.id} style={styles.personBox}>
              <View style={styles.rowBetween}>
                {renderTeamToggle(g.team, (team) => updateGoal(g.id, { team }))}
                <View style={styles.chipRow}>
                  {(['1', '2'] as const).map((h) => (
                    <Pressable
                      key={h}
                      style={[
                        styles.miniChip,
                        g.half === h && styles.miniChipActive,
                      ]}
                      onPress={() => updateGoal(g.id, { half: h })}
                    >
                      <Text
                        style={[
                          styles.miniChipText,
                          g.half === h && styles.miniChipTextActive,
                        ]}
                      >
                        {h}°T
                      </Text>
                    </Pressable>
                  ))}
                  <Pressable
                    style={styles.delBtn}
                    onPress={() => removeGoal(g.id)}
                  >
                    <Text style={styles.delBtnText}>✕</Text>
                  </Pressable>
                </View>
              </View>

              <Text style={styles.teamSubLabel}>
                {g.team === 'casa'
                  ? data.match.squadraCasa
                  : data.match.squadraFuori}
              </Text>

              <View style={[styles.rowBetween, { marginTop: 2 }]}>
                <View style={styles.row2}>
                  <Text style={styles.miniLabel}>Min.</Text>
                  <TextInput
                    style={[styles.input, { width: 64 }]}
                    keyboardType="number-pad"
                    value={String(g.minute)}
                    onChangeText={(txt) =>
                      updateGoal(g.id, {
                        minute: parseInt(txt.replace(/[^0-9]/g, ''), 10) || 1,
                      })
                    }
                  />
                </View>
                <View style={styles.switchRow}>
                  <Text style={styles.miniLabel}>Rigore (R)</Text>
                  <Switch
                    value={g.isPenalty}
                    onValueChange={(v) => updateGoal(g.id, { isPenalty: v })}
                  />
                </View>
              </View>
            </View>
          ))}
          {data.goals.length === 0 && (
            <Text style={styles.emptyText}>Nessuna rete (0 - 0)</Text>
          )}
          <Pressable style={styles.addCardBtn} onPress={addGoal}>
            <Text style={styles.addCardBtnText}>+ Aggiungi Rete</Text>
          </Pressable>
        </View>

        {/* Disciplinary */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Disciplina ({data.disciplinary.length})
          </Text>
          {data.disciplinary.map((d) => {
            const isExp = d.needsDescription;
            return (
              <View
                key={d.id}
                style={[
                  styles.discBox,
                  d.lowConfidence && styles.personNeedsReview,
                  isExp && styles.discBoxExpulsion,
                ]}
              >
                <View style={styles.rowBetween}>
                  {renderTeamToggle(d.team, (team) =>
                    updateDisc(d.id, { team })
                  )}
                  <View style={styles.chipRow}>
                    {(['1', '2'] as const).map((h) => (
                      <Pressable
                        key={h}
                        style={[
                          styles.miniChip,
                          d.half === h && styles.miniChipActive,
                        ]}
                        onPress={() => updateDisc(d.id, { half: h })}
                      >
                        <Text
                          style={[
                            styles.miniChipText,
                            d.half === h && styles.miniChipTextActive,
                          ]}
                        >
                          {h}°T
                        </Text>
                      </Pressable>
                    ))}
                    <Pressable
                      style={styles.delBtn}
                      onPress={() => removeDisc(d.id)}
                    >
                      <Text style={styles.delBtnText}>✕</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={[styles.chipRow, { flexWrap: 'wrap' }]}>
                  {DISC_CATEGORIES.map((cat) => (
                    <Pressable
                      key={cat.key}
                      style={[
                        styles.miniChip,
                        d.category === cat.key && styles.miniChipActive,
                      ]}
                      onPress={() => changeDiscCategory(d.id, cat.key)}
                    >
                      <Text
                        style={[
                          styles.miniChipText,
                          d.category === cat.key && styles.miniChipTextActive,
                        ]}
                      >
                        {cat.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.rowGap}>
                  <View style={styles.numCol}>
                    <Text style={styles.miniLabel}>Min.</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="number-pad"
                      value={String(d.minute)}
                      onChangeText={(txt) =>
                        updateDisc(d.id, {
                          minute: parseInt(txt.replace(/[^0-9]/g, ''), 10) || 1,
                          lowConfidence: false,
                        })
                      }
                    />
                  </View>
                  <View style={styles.numCol}>
                    <Text style={styles.miniLabel}>N°</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="number-pad"
                      value={d.shirtNumber ?? ''}
                      placeholder="—"
                      onChangeText={(txt) => updateDiscShirtNumber(d, txt)}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.miniLabel}>Cognome e Nome</Text>
                    <TextInput
                      style={styles.input}
                      value={d.personFullName}
                      autoCapitalize="characters"
                      onChangeText={(txt) =>
                        updateDisc(d.id, {
                          personFullName: txt.toUpperCase(),
                          lowConfidence: false,
                        })
                      }
                    />
                  </View>
                </View>

                <Pressable
                  style={styles.pickerBtn}
                  onPress={() => setMotivoPickerId(d.id)}
                >
                  <Text style={styles.motivoText}>
                    {d.taccuinoAbbr ? `[${d.taccuinoAbbr}] ` : ''}
                    {getMotivoLabel(d)}
                  </Text>
                  <Text style={styles.pickerHint}>Tocca per cambiare motivo</Text>
                </Pressable>

                {isExp && (
                  <View style={{ marginTop: 4 }}>
                    <Text style={styles.expPrompt}>
                      Scrivi la motivazione / descrizione dei fatti per questa
                      espulsione:
                    </Text>
                    <TextInput
                      style={[
                        styles.input,
                        { minHeight: 72, textAlignVertical: 'top' },
                      ]}
                      multiline
                      value={d.description}
                      onChangeText={(txt) =>
                        updateDisc(d.id, {
                          description: txt.replace(/[\r\n]+/g, ' '),
                        })
                      }
                      placeholder="Descrivi i fatti avvenuti (senza andare a capo)..."
                    />
                  </View>
                )}
              </View>
            );
          })}
          {data.disciplinary.length === 0 && (
            <Text style={styles.emptyText}>Nessun provvedimento disciplinare</Text>
          )}
          <Pressable style={styles.addCardBtn} onPress={addDisc}>
            <Text style={styles.addCardBtnText}>+ Aggiungi Provvedimento</Text>
          </Pressable>
        </View>

        {/* Involved Players */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>
              Liste Gara ({sortedFilteredPlayers.length})
            </Text>
            <View style={styles.chipRow}>
              {(
                [
                  { key: 'all' as const, label: 'Tutti' },
                  { key: 'casa' as const, label: 'Casa' },
                  { key: 'fuori' as const, label: 'Fuori' },
                ]
              ).map((f) => (
                <Pressable
                  key={f.key}
                  style={[
                    styles.miniChip,
                    listeFilter === f.key && styles.miniChipActive,
                  ]}
                  onPress={() => setListeFilter(f.key)}
                >
                  <Text
                    style={[
                      styles.miniChipText,
                      listeFilter === f.key && styles.miniChipTextActive,
                    ]}
                  >
                    {f.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {sortedFilteredPlayers.map((p) => (
            <View
              key={p.id}
              style={[
                styles.personBox,
                p.needsReview && styles.personNeedsReview,
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={[styles.chipRow, { flexWrap: 'wrap', flex: 1 }]}>
                  <Pressable
                    style={[
                      styles.miniChip,
                      p.team === 'casa' && styles.miniChipActive,
                    ]}
                    onPress={() =>
                      updatePlayer(p.id, {
                        team: p.team === 'casa' ? 'fuori' : 'casa',
                      })
                    }
                  >
                    <Text
                      style={[
                        styles.miniChipText,
                        p.team === 'casa' && styles.miniChipTextActive,
                      ]}
                    >
                      {p.team.toUpperCase()}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={styles.miniChip}
                    onPress={() =>
                      updatePlayer(p.id, {
                        roleType:
                          p.roleType === 'titolare' ? 'riserva' : 'titolare',
                      })
                    }
                  >
                    <Text style={styles.miniChipText}>
                      {p.roleType === 'titolare' ? 'TIT' : 'RIS'}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.chipRow}>
                  {(
                    [
                      { val: 'C' as CaptainRole, label: 'CAP' },
                      { val: 'V' as CaptainRole, label: 'VICE' },
                    ]
                  ).map((opt) => (
                    <Pressable
                      key={opt.label}
                      style={[
                        styles.miniChip,
                        p.captainRole === opt.val && styles.miniChipActive,
                      ]}
                      onPress={() =>
                        updatePlayer(p.id, {
                          captainRole:
                            p.captainRole === opt.val ? '' : opt.val,
                        })
                      }
                    >
                      <Text
                        style={[
                          styles.miniChipText,
                          p.captainRole === opt.val && styles.miniChipTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  ))}
                  <Pressable
                    style={styles.delBtn}
                    onPress={() => removePlayer(p.id)}
                  >
                    <Text style={styles.delBtnText}>✕</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.rowGap}>
                <View style={styles.numCol}>
                  <Text style={styles.miniLabel}>N°</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="number-pad"
                    value={p.shirtNumber}
                    onChangeText={(txt) =>
                      updatePlayer(p.id, {
                        shirtNumber: txt.replace(/[^0-9]/g, ''),
                      })
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.miniLabel}>Cognome</Text>
                  <TextInput
                    style={styles.input}
                    value={p.surname}
                    autoCapitalize="characters"
                    onChangeText={(txt) =>
                      updatePlayer(p.id, { surname: txt.toUpperCase() })
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.miniLabel}>Nome</Text>
                  <TextInput
                    style={styles.input}
                    value={p.name}
                    autoCapitalize="characters"
                    onChangeText={(txt) =>
                      updatePlayer(p.id, { name: txt.toUpperCase() })
                    }
                  />
                </View>
              </View>

              <View style={styles.rowGap}>
                <View style={{ width: 112 }}>
                  <Text style={styles.miniLabel}>Nato il</Text>
                  <TextInput
                    style={styles.input}
                    value={p.birthDate}
                    placeholder="GG/MM/AAAA"
                    onChangeText={(txt) =>
                      updatePlayer(p.id, { birthDate: txt })
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.miniLabel}>N° Documento</Text>
                  <TextInput
                    style={styles.input}
                    value={p.docNumber}
                    autoCapitalize="characters"
                    onChangeText={(txt) =>
                      updatePlayer(p.id, {
                        docNumber: txt.toUpperCase(),
                        needsReview: false,
                      })
                    }
                  />
                </View>
              </View>

              <DocTypeSelector
                docType={p.docType}
                onSelect={(code) => updatePlayer(p.id, { docType: code })}
              />
            </View>
          ))}
          {sortedFilteredPlayers.length === 0 && (
            <Text style={styles.emptyText}>Nessun calciatore in questa vista</Text>
          )}
          <View style={styles.actionSplitRow}>
            <Pressable
              style={[styles.addCardBtn, { flex: 1 }]}
              onPress={addPlayer}
            >
              <Text style={styles.addCardBtnText}>+ Aggiungi Manuale</Text>
            </Pressable>
            {(data.rosterPlayers?.length ?? 0) > 0 && (
              <Pressable
                style={[styles.addCardBtn, { flex: 1 }]}
                onPress={() => setRosterPickerKind('player')}
              >
                <Text style={styles.addCardBtnText}>Scegli da Distinta</Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Involved Staff */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Dirigenti / Tecnici coinvolti ({data.staff.length})
          </Text>
          {data.staff.map((s) => (
            <View key={s.id} style={styles.personBox}>
              <View style={styles.rowBetween}>
                {renderTeamToggle(s.team, (team) =>
                  updateStaff(s.id, { team })
                )}
                <Pressable
                  style={styles.delBtn}
                  onPress={() => removeStaff(s.id)}
                >
                  <Text style={styles.delBtnText}>✕</Text>
                </Pressable>
              </View>

              <View style={[styles.chipRow, { flexWrap: 'wrap' }]}>
                {QUICK_STAFF_ROLES.map((r) => (
                  <Pressable
                    key={r.code}
                    style={[
                      styles.miniChip,
                      s.roleCode === r.code && styles.miniChipActive,
                    ]}
                    onPress={() =>
                      updateStaff(s.id, { roleCode: r.code, roleLabel: r.label })
                    }
                  >
                    <Text
                      style={[
                        styles.miniChipText,
                        s.roleCode === r.code && styles.miniChipTextActive,
                      ]}
                    >
                      {r.short}
                    </Text>
                  </Pressable>
                ))}
                <Pressable
                  style={[
                    styles.miniChip,
                    !QUICK_STAFF_ROLES.some((r) => r.code === s.roleCode) &&
                      styles.miniChipActive,
                  ]}
                  onPress={() => setRolePickerId(s.id)}
                >
                  <Text
                    style={[
                      styles.miniChipText,
                      !QUICK_STAFF_ROLES.some((r) => r.code === s.roleCode) &&
                        styles.miniChipTextActive,
                    ]}
                  >
                    Altro ruolo
                  </Text>
                </Pressable>
              </View>

              <Text style={styles.teamSubLabel}>Ruolo: {s.roleLabel}</Text>

              <View style={styles.rowGap}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.miniLabel}>Cognome</Text>
                  <TextInput
                    style={styles.input}
                    value={s.surname}
                    autoCapitalize="characters"
                    onChangeText={(txt) =>
                      updateStaff(s.id, { surname: txt.toUpperCase() })
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.miniLabel}>Nome</Text>
                  <TextInput
                    style={styles.input}
                    value={s.name}
                    autoCapitalize="characters"
                    onChangeText={(txt) =>
                      updateStaff(s.id, { name: txt.toUpperCase() })
                    }
                  />
                </View>
              </View>

              <View style={styles.row2}>
                <Text style={styles.miniLabel}>N° Doc:</Text>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={s.docNumber}
                  autoCapitalize="characters"
                  onChangeText={(txt) =>
                    updateStaff(s.id, { docNumber: txt.toUpperCase() })
                  }
                />
              </View>

              <DocTypeSelector
                docType={s.docType}
                onSelect={(code) => updateStaff(s.id, { docType: code })}
              />
            </View>
          ))}
          {data.staff.length === 0 && (
            <Text style={styles.emptyText}>
              Nessun dirigente / tecnico coinvolto
            </Text>
          )}
          <View style={styles.actionSplitRow}>
            <Pressable
              style={[styles.addCardBtn, { flex: 1 }]}
              onPress={addStaff}
            >
              <Text style={styles.addCardBtnText}>+ Aggiungi Dirigente</Text>
            </Pressable>
            {(data.rosterStaff?.length ?? 0) > 0 && (
              <Pressable
                style={[styles.addCardBtn, { flex: 1 }]}
                onPress={() => setRosterPickerKind('staff')}
              >
                <Text style={styles.addCardBtnText}>Scegli da Distinta</Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Substitutions */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Sostituzioni ({data.substitutions.length})
          </Text>
          {data.substitutions.map((s) => (
            <View
              key={s.id}
              style={[
                styles.personBox,
                s.lowConfidence && styles.personNeedsReview,
              ]}
            >
              <View style={styles.rowBetween}>
                {renderTeamToggle(s.team, (team) => updateSub(s.id, { team }))}
                <View style={styles.chipRow}>
                  {(['1', '2'] as const).map((h) => (
                    <Pressable
                      key={h}
                      style={[
                        styles.miniChip,
                        s.half === h && styles.miniChipActive,
                      ]}
                      onPress={() => updateSub(s.id, { half: h })}
                    >
                      <Text
                        style={[
                          styles.miniChipText,
                          s.half === h && styles.miniChipTextActive,
                        ]}
                      >
                        {h}°T
                      </Text>
                    </Pressable>
                  ))}
                  <Pressable
                    style={styles.delBtn}
                    onPress={() => removeSub(s.id)}
                  >
                    <Text style={styles.delBtnText}>✕</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.rowGap}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.miniLabel}>Min.</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="number-pad"
                    value={String(s.minute)}
                    onChangeText={(txt) =>
                      updateSub(s.id, {
                        minute: parseInt(txt.replace(/[^0-9]/g, ''), 10) || 1,
                        lowConfidence: false,
                      })
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.miniLabel}>Esce N°</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="number-pad"
                    value={s.outShirtNumber}
                    onChangeText={(txt) =>
                      updateSubShirtNumber(s, 'outShirtNumber', txt)
                    }
                  />
                </View>
                <Text
                  style={{
                    paddingBottom: 8,
                    fontWeight: '700',
                    color: '#4B5563',
                  }}
                >
                  →
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.miniLabel}>Entra N°</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="number-pad"
                    value={s.inShirtNumber}
                    onChangeText={(txt) =>
                      updateSubShirtNumber(s, 'inShirtNumber', txt)
                    }
                  />
                </View>
              </View>
            </View>
          ))}
          {data.substitutions.length === 0 && (
            <Text style={styles.emptyText}>Nessuna sostituzione</Text>
          )}
          <Pressable style={styles.addCardBtn} onPress={addSub}>
            <Text style={styles.addCardBtnText}>+ Aggiungi Sostituzione</Text>
          </Pressable>
        </View>

        <View style={styles.footerBtns}>
          <Pressable style={styles.backBtn} onPress={onBack}>
            <Text style={styles.backBtnText}>Indietro</Text>
          </Pressable>
          <Pressable style={styles.nextBtn} onPress={handleProceed}>
            <Text style={styles.nextBtnText}>Vai a Sinfonia4You →</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Motivo Picker Modal */}
      <Modal
        visible={Boolean(activeMotivoEntry)}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: '#F6F7FB' }}>
          <View style={styles.modalHeader}>
            <Text style={styles.sectionTitle}>Seleziona Motivo</Text>
            <Pressable onPress={() => setMotivoPickerId(null)}>
              <Text style={styles.modalClose}>Chiudi</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>
            {activeMotivoEntry &&
              (MOTIVI_BY_CATEGORY[activeMotivoEntry.category] ?? []).map(
                (opt) => (
                  <Pressable
                    key={opt.value}
                    style={[
                      styles.modalOption,
                      activeMotivoEntry.motivoCode === opt.value &&
                        styles.modalOptionActive,
                    ]}
                    onPress={() => {
                      updateDisc(activeMotivoEntry.id, {
                        motivoCode: opt.value,
                      });
                      setMotivoPickerId(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.modalOptionText,
                        activeMotivoEntry.motivoCode === opt.value &&
                          styles.modalOptionTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                )
              )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Staff Role Picker Modal */}
      <Modal
        visible={Boolean(activeRoleStaff)}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: '#F6F7FB' }}>
          <View style={styles.modalHeader}>
            <Text style={styles.sectionTitle}>Seleziona Ruolo Dirigente</Text>
            <Pressable onPress={() => setRolePickerId(null)}>
              <Text style={styles.modalClose}>Chiudi</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>
            {activeRoleStaff &&
              DIRIGENTI_ROLES.map((opt) => (
                <Pressable
                  key={opt.value}
                  style={[
                    styles.modalOption,
                    activeRoleStaff.roleCode === opt.value &&
                      styles.modalOptionActive,
                  ]}
                  onPress={() => {
                    updateStaff(activeRoleStaff.id, {
                      roleCode: opt.value,
                      roleLabel: opt.label,
                    });
                    setRolePickerId(null);
                  }}
                >
                  <Text
                    style={[
                      styles.modalOptionText,
                      activeRoleStaff.roleCode === opt.value &&
                        styles.modalOptionTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Pick from Distinta Roster Modal */}
      <Modal
        visible={Boolean(rosterPickerKind)}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: '#F6F7FB' }}>
          <View style={styles.modalHeader}>
            <Text style={styles.sectionTitle}>
              {rosterPickerKind === 'player'
                ? 'Scegli Calciatore da Distinta'
                : 'Scegli Dirigente da Distinta'}
            </Text>
            <Pressable onPress={() => setRosterPickerKind(null)}>
              <Text style={styles.modalClose}>Chiudi</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>
            {rosterPickerKind === 'player' &&
              availableRosterPlayers.map((rp) => (
                <Pressable
                  key={rp.id}
                  style={styles.modalOption}
                  onPress={() => {
                    onChange({
                      ...data,
                      players: [...data.players, { ...rp, id: makeId('ply') }],
                    });
                    setRosterPickerKind(null);
                  }}
                >
                  <Text style={styles.modalOptionText}>
                    [{rp.team.toUpperCase()} · {rp.roleType === 'titolare' ? 'TIT' : 'RIS'}] #
                    {rp.shirtNumber} {rp.surname} {rp.name} ({rp.docNumber})
                  </Text>
                </Pressable>
              ))}
            {rosterPickerKind === 'player' && availableRosterPlayers.length === 0 && (
              <Text style={styles.emptyText}>
                Tutti i calciatori letti dalle distinte sono già presenti.
              </Text>
            )}

            {rosterPickerKind === 'staff' &&
              availableRosterStaff.map((rs) => (
                <Pressable
                  key={rs.id}
                  style={styles.modalOption}
                  onPress={() => {
                    onChange({
                      ...data,
                      staff: [...data.staff, { ...rs, id: makeId('stf') }],
                    });
                    setRosterPickerKind(null);
                  }}
                >
                  <Text style={styles.modalOptionText}>
                    [{rs.team.toUpperCase()}] {rs.roleLabel}: {rs.surname} {rs.name} (
                    {rs.docNumber || 'Doc. da inserire'})
                  </Text>
                </Pressable>
              ))}
            {rosterPickerKind === 'staff' && availableRosterStaff.length === 0 && (
              <Text style={styles.emptyText}>
                Tutti i dirigenti letti dalle distinte sono già presenti.
              </Text>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Raw OCR Text Inspection Modal */}
      <Modal
        visible={showOcrModal}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: '#F6F7FB' }}>
          <View style={styles.modalHeader}>
            <Text style={styles.sectionTitle}>Testo OCR Estratto</Text>
            <Pressable onPress={() => setShowOcrModal(false)}>
              <Text style={styles.modalClose}>Chiudi</Text>
            </Pressable>
          </View>
          <View style={styles.ocrTabRow}>
            {OCR_TABS.map((t) => (
              <Pressable
                key={t.key}
                style={[
                  styles.miniChip,
                  ocrTab === t.key && styles.miniChipActive,
                ]}
                onPress={() => setOcrTab(t.key)}
              >
                <Text
                  style={[
                    styles.miniChipText,
                    ocrTab === t.key && styles.miniChipTextActive,
                  ]}
                >
                  {t.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <ScrollView contentContainerStyle={{ padding: 14 }}>
            <Text style={styles.rawOcrText} selectable>
              {data.rawOcrText?.[ocrTab] || '(Nessun testo rilevato per questo foglio)'}
            </Text>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 40 },
  warnBox: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  warnTitle: { fontWeight: '700', color: '#92400E', fontSize: 14 },
  warnItem: { color: '#78350F', fontSize: 13 },
  ocrInspectBtn: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  ocrInspectBtnText: { color: '#1D4ED8', fontWeight: '700', fontSize: 13 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#1E3A8A' },
  matchLine: { fontSize: 13, color: '#6B7280' },
  row3: { flexDirection: 'row', gap: 10 },
  row2: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  rowGap: { flexDirection: 'row', gap: 8, alignItems: 'flex-end', marginTop: 4 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  actionSplitRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  numCol: { width: 56 },
  col: { flex: 1, gap: 4 },
  miniLabel: { fontSize: 12, color: '#4B5563', fontWeight: '600' },
  teamSubLabel: { fontSize: 12, color: '#374151', fontWeight: '600' },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 7,
    fontSize: 14,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  emptyText: { fontSize: 13, color: '#6B7280' },
  chipRow: { flexDirection: 'row', gap: 4, flexShrink: 0 },
  miniChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
  },
  miniChipActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  miniChipText: { fontSize: 11, fontWeight: '700', color: '#4B5563' },
  miniChipTextActive: { color: '#FFFFFF' },
  delBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    marginLeft: 2,
  },
  delBtnText: { fontSize: 11, fontWeight: '800', color: '#B91C1C' },
  addCardBtn: {
    marginTop: 2,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  addCardBtnText: { color: '#1D4ED8', fontWeight: '700', fontSize: 13 },
  discBox: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 6,
  },
  discBoxExpulsion: {
    backgroundColor: '#FFF7ED',
    borderColor: '#EA580C',
  },
  pickerBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    padding: 8,
    gap: 2,
  },
  motivoText: { fontSize: 12, color: '#374151', fontWeight: '500' },
  pickerHint: { fontSize: 11, color: '#1D4ED8', fontWeight: '600' },
  expPrompt: { fontSize: 13, fontWeight: '700', color: '#C2410C', marginBottom: 4 },
  personBox: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 6,
  },
  personNeedsReview: { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  footerBtns: { flexDirection: 'row', gap: 10, marginTop: 6 },
  backBtn: {
    flex: 1,
    backgroundColor: '#E5E7EB',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  backBtnText: { color: '#374151', fontWeight: '700', fontSize: 15 },
  nextBtn: {
    flex: 2,
    backgroundColor: '#1D4ED8',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  nextBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  modalClose: { fontSize: 16, color: '#1D4ED8', fontWeight: '600' },
  modalOption: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    padding: 12,
  },
  modalOptionActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  modalOptionText: { fontSize: 14, color: '#111827' },
  modalOptionTextActive: { color: '#FFFFFF', fontWeight: '600' },
  ocrTabRow: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  rawOcrText: {
    fontSize: 12,
    lineHeight: 18,
    color: '#111827',
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
});
