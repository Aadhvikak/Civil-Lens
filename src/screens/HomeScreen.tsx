import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
  Modal,
  ScrollView,
  Image,
  Dimensions,
} from 'react-native';
import { fetchLatestBills, fetchBillTitles, fetchBillDetails } from '../services/congressAPI';
import { simplifyBill, summarizeBillDetails } from '../services/gemini';
import { saveBill } from '../services/firestoreService';
import { COLORS, SIZES, FONTS } from '../constants/theme';
import { ensureSignedIn } from '../services/firebase';

import { useIsFocused } from '@react-navigation/native';

export default function HomeScreen() {
  const windowHeight = Dimensions.get('window').height;
  const headerImageHeight = Math.round(windowHeight * 0.45); // a little less than half
  const [bills, setBills] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSummary, setDetailSummary] = useState<any | null>(null);

  async function handleShowDetails(item: any) {
    try {
      setModalVisible(true);
      setDetailLoading(true);
      setDetailSummary(null);

      const billType = item.type || item.billType;
      if (!item.congress || !billType || !item.number) {
        setDetailSummary({ title: 'No details', purposeSummary: 'Missing bill identifiers.' });
        return;
      }

      const d = await fetchBillDetails(item.congress, billType, item.number);

      console.log('handleShowDetails - fetched raw details:', d.raw);

      const summary = await summarizeBillDetails({
        purpose: d.purpose,
        enactmentDate: d.enactmentDate,
        sponsorName: d.sponsorName,
        sponsorParty: d.sponsorParty,
        titles: item._titles || [],
        latestActionText: item.latestAction?.text,
        raw: d.raw,
      });

      if (!summary.sponsor && d.sponsorName) {
        summary.sponsor = `${d.sponsorName}${d.sponsorParty ? ` (${d.sponsorParty})` : ''}`;
      }

      if (!summary.enactmentDate && d.enactmentDate) summary.enactmentDate = d.enactmentDate;

  (summary as any)._raw = d.raw;

      console.log('handleShowDetails - summary:', summary);

      setDetailSummary(summary);
    } catch (err) {
      console.error('Failed to load details', err);
      setDetailSummary({ title: 'Error', purposeSummary: 'Failed to load bill details.' });
    } finally {
      setDetailLoading(false);
    }
  }

  async function loadBills(overrideQuery?: string) {
    try {
      setLoading(true);
  const currentQuery = overrideQuery !== undefined ? overrideQuery : query;
  const fetchLimit = currentQuery && currentQuery.trim().length > 0 ? 200 : 4;
  const data = await fetchLatestBills(fetchLimit, currentQuery);
      console.log('Bill data:', JSON.stringify(data[0], null, 2)); // Log the first bill's structure
      const enriched: any[] = [];

          const q = currentQuery?.trim() ?? '';
          if (q.length > 0) {
            const ql = q.toLowerCase();

        const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const tokens = ql.split(/\s+/).filter(Boolean);
        function titleHasAllTokens(b: any) {
          const titleToCheck = ((b.simpleTitle || b.title) || '').toLowerCase();
          if (!titleToCheck) return false;
          return tokens.every((t) => {
            const re = new RegExp('\\b' + escapeRegExp(t) + '\\b', 'i');
            return re.test(titleToCheck);
          });
        }

        const filtered = data.filter((b: any) => titleHasAllTokens(b));

        if (filtered.length === 0) {
          setBills([]);
          setLoading(false);
          return;
        }
        function scoreRaw(b: any) {
          let score = 0;
          const t = (b.title || '') + ' ' + (b.latestAction?.text || '');
          const tl = t.toLowerCase();
          if (tl === ql) score += 1000;
          if (tl.startsWith(ql)) score += 300;
          if (tl.includes(ql)) score += 200;
          const distance = Math.abs(tl.length - ql.length);
          score += Math.max(0, 50 - distance);
          if (b.updateDate) {
            const year = parseInt((b.updateDate || '').slice(0,4)) || 0;
            score += Math.max(0, 5 - (new Date().getFullYear() - year));
          }
          return score;
        }

  const scored = filtered.map((b: any) => ({ b, s: scoreRaw(b) }));
        scored.sort((a: any, b: any) => b.s - a.s);
        const topCandidates = scored.slice(0, 10).map((x: any) => x.b);

        for (const b of topCandidates) {
          const billType = b.type || b.billType;
          if (!b.congress || !billType || !b.number) continue;
          const titles = await fetchBillTitles(b.congress, billType, b.number);
          const titleStrings = titles.map((t: any) => t.title);
          const simp = await simplifyBill({ latestActionText: b.latestAction?.text, titles: titleStrings });
          enriched.push({ ...b, ...simp, _titles: titleStrings });
        }
        setBills(enriched);
  } else {
        for (const b of data) {
          const billType = b.type || b.billType;
          if (!b.congress || !billType || !b.number) continue;
          const titles = await fetchBillTitles(b.congress, billType, b.number);
          const titleStrings = titles.map((t: any) => t.title);
          const simp = await simplifyBill({ latestActionText: b.latestAction?.text, titles: titleStrings });
          enriched.push({ ...b, ...simp, _titles: titleStrings });
        }
        setBills(enriched);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  const isFocused = useIsFocused();

  useEffect(() => {
    // initial load
    loadBills();
  }, []);

  useEffect(() => {
    // when screen is blurred (navigated away), reset the search box and reload list
    if (!isFocused) {
      if (query !== '') setQuery('');
      // reload default (small) list immediately
      loadBills('');
    }
  }, [isFocused]);

  return (
    <View style={s.container}>
      <Image
        source={require('../../assets/images/congressImage.jpg')}
        style={[s.headerImage, { height: headerImageHeight }]}
        resizeMode="cover"
        accessible
        accessibilityLabel="Congress image header"
      />
      <TextInput
        style={s.search}
        placeholder="Search bills..."
        placeholderTextColor={COLORS.gray}
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={() => loadBills()}
      />
      {loading ? (
        <ActivityIndicator color={COLORS.primary} size="large" style={s.loader} />
      ) : (
        <FlatList
          data={bills}
          keyExtractor={(item) => `${item.congress}-${item.type}-${item.number}`}
          renderItem={({ item }) => (
            <View style={s.card}>
              <TouchableOpacity onPress={() => handleShowDetails(item)}>
                <Text style={s.title}>{item.simpleTitle || item.title}</Text>
              </TouchableOpacity>
              <Text style={s.date}>{item.latestAction?.date}</Text>
              <Text style={s.summary}>{item.summary || item.latestAction?.text}</Text>
              <View style={s.metadata}>
                <Text style={s.tag}>Bill {item.type} {item.number}</Text>
                <Text style={s.tag}>Congress {item.congress}</Text>
              </View>
              <TouchableOpacity
                style={s.save}
                onPress={async () => {
                  try {
                    // Ensure user is signed-in (anonymous or other)
                    const uid = await ensureSignedIn();
                    if (!uid) {
                      throw new Error('Unable to authenticate user');
                    }

                    const billData = {
                      id: `${item.congress}-${item.type}-${item.number}`,
                      congress: Number(item.congress) || 0,
                      billType: item.type || '',
                      number: Number(item.number) || 0,
                      latestActionDate: item.latestAction?.date || null,
                      latestActionText: item.latestAction?.text || '',
                      simpleTitle: item.simpleTitle || item.title || 'Untitled Bill',
                      summary: item.summary || item.latestAction?.text || 'No summary available',
                      userId: uid,
                      savedAt: new Date().toISOString(), // Add timestamp
                    };

                    // Validate required fields
                    if (!billData.id || !billData.congress || !billData.billType) {
                      throw new Error('Missing required bill information');
                    }

                    await saveBill(billData);
                    Alert.alert('Success', 'Bill saved successfully');
                  } catch (error) {
                    console.error('Error saving bill:', error);
                    Alert.alert('Error', 'Failed to save bill');
                  }
                }}
              >
                <Text style={s.saveText}>Save</Text>
              </TouchableOpacity>
            </View>
          )}
          contentContainerStyle={s.list}
        />
      )}
      
      <Modal visible={modalVisible} animationType="slide" transparent={true}>
        <View style={s.modalContainer}>
          <View style={s.modalCard}>
            {detailLoading ? (
              <ActivityIndicator color={COLORS.primary} size="large" />
            ) : detailSummary ? (
              <ScrollView>
                <Text style={s.modalTitle}>{detailSummary.title || 'Bill details'}</Text>
                
                {detailSummary.formattedText ? (
                  <Text style={s.modalText}>{detailSummary.formattedText}</Text>
                ) : (
                  <>
                    <Text style={s.modalText}>{detailSummary.purposeSummary}</Text>
                    {detailSummary.enactmentDate ? (
                      <Text style={s.modalMeta}>Enactment date: {detailSummary.enactmentDate}</Text>
                    ) : null}
                    {detailSummary.sponsor ? (
                      <Text style={s.modalMeta}>Sponsor: {detailSummary.sponsor}</Text>
                    ) : null}
                  </>
                )}
                
                {(!detailSummary.formattedText) && detailSummary._raw ? (
                  <View style={{ marginTop: SIZES.small }}>
                    <Text style={s.modalMeta}>Details</Text>
                    
                    {detailSummary.title ? (<Text style={s.modalText}>{detailSummary.title}</Text>) : null}
                    
                    {(detailSummary.purposeSummary || detailSummary._raw?.purpose || detailSummary._raw?.summary) ? (
                      <Text style={s.modalText}>Purpose: {detailSummary.purposeSummary || detailSummary._raw?.purpose || detailSummary._raw?.summary}</Text>
                    ) : null}
                    
                    {detailSummary._raw?.originChamber || detailSummary._raw?.origin || detailSummary._raw?.chamber ? (
                      <Text style={s.modalMeta}>Origin: {detailSummary._raw?.originChamber || detailSummary._raw?.origin || detailSummary._raw?.chamber}</Text>
                    ) : null}
                    
                    {detailSummary.sponsor ? (
                      <Text style={s.modalMeta}>Sponsor: {detailSummary.sponsor}</Text>
                    ) : (detailSummary._raw?.sponsor || detailSummary._raw?.sponsorName) ? (
                      <Text style={s.modalMeta}>Sponsor: {detailSummary._raw?.sponsorName || JSON.stringify(detailSummary._raw?.sponsor)}</Text>
                    ) : null}
                    
                    {detailSummary._raw?.committees || detailSummary._raw?.committee ? (
                      <Text style={s.modalMeta}>Committees: {Array.isArray(detailSummary._raw?.committees) ? detailSummary._raw?.committees.join(', ') : String(detailSummary._raw?.committee)}</Text>
                    ) : null}
                    
                    {typeof detailSummary._raw?.cosponsors === 'number' || typeof detailSummary._raw?.cosponsorsCount === 'number' || typeof detailSummary._raw?.cosponsorCount === 'number' ? (
                      <Text style={s.modalMeta}>Cosponsors: {detailSummary._raw?.cosponsorsCount ?? detailSummary._raw?.cosponsorCount ?? detailSummary._raw?.cosponsors}</Text>
                    ) : Array.isArray(detailSummary._raw?.cosponsors) ? (
                      <Text style={s.modalMeta}>Cosponsors: {detailSummary._raw?.cosponsors.length}</Text>
                    ) : null}
                    
                    {detailSummary.enactmentDate || detailSummary._raw?.enactedDate || detailSummary._raw?.enactmentDate ? (
                      <Text style={s.modalMeta}>Enactment date: {detailSummary.enactmentDate || detailSummary._raw?.enactedDate || detailSummary._raw?.enactmentDate}</Text>
                    ) : null}
                    
                    {detailSummary._raw?.latestAction || detailSummary._raw?.latestActionText || detailSummary._raw?.lastAction ? (
                      <Text style={s.modalText}>Latest action: {detailSummary._raw?.latestAction?.text || detailSummary._raw?.latestActionText || detailSummary._raw?.lastAction?.text || String(detailSummary._raw?.lastAction)}</Text>
                    ) : null}
                  </View>
                ) : null}
                <TouchableOpacity style={s.save} onPress={() => setModalVisible(false)}>
                  <Text style={s.saveText}>Close</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : (
              <View>
                <Text style={s.modalTitle}>No details available</Text>
                <TouchableOpacity style={s.save} onPress={() => setModalVisible(false)}>
                  <Text style={s.saveText}>Close</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { 
    flex: 1, 
    padding: SIZES.padding,
    backgroundColor: COLORS.backgroundLight
  },
  loader: {
    flex: 1,
    justifyContent: 'center'
  },
  list: {
    paddingBottom: SIZES.padding
  },
  search: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.borderRadius,
    padding: SIZES.padding,
    marginBottom: SIZES.margin,
    backgroundColor: COLORS.cardLight,
    fontSize: SIZES.medium,
    color: COLORS.textLight
  },
  card: {
    backgroundColor: COLORS.cardLight,
    padding: SIZES.padding,
    marginBottom: SIZES.margin,
    borderRadius: SIZES.borderRadius,
    borderWidth: 1,
    borderColor: COLORS.border,
    elevation: 2,
    shadowColor: COLORS.textLight,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4
  },
  title: { 
    fontFamily: FONTS.bold,
    fontSize: SIZES.large,
    color: COLORS.primary,
    marginBottom: SIZES.small
  },
  date: { 
    color: COLORS.gray,
    fontSize: SIZES.small,
    marginBottom: SIZES.small,
    fontFamily: FONTS.regular
  },
  summary: {
    fontSize: SIZES.medium,
    color: COLORS.textLight,
    marginBottom: SIZES.small,
    lineHeight: 22,
    fontFamily: FONTS.regular
  },
  metadata: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: SIZES.small
  },
  tag: {
    backgroundColor: COLORS.accentBlue,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: SIZES.borderRadius / 2,
    color: COLORS.cardLight,
    fontSize: SIZES.small,
    fontFamily: FONTS.regular
  },
  save: {
    marginTop: SIZES.small,
    backgroundColor: COLORS.secondary,
    padding: SIZES.small,
    borderRadius: SIZES.borderRadius,
    alignItems: 'center'
  },
  saveText: {
    color: COLORS.cardLight,
    fontFamily: FONTS.bold,
    fontSize: SIZES.medium
  }
  ,
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: SIZES.padding,
  },
  modalCard: {
    backgroundColor: COLORS.cardLight,
    borderRadius: SIZES.borderRadius,
    padding: SIZES.padding,
    maxHeight: '80%'
  },
  modalTitle: {
    fontFamily: FONTS.bold,
    fontSize: SIZES.large,
    color: COLORS.primary,
    marginBottom: SIZES.small
  },
  modalText: {
    color: COLORS.textLight,
    fontSize: SIZES.medium,
    marginBottom: SIZES.small,
    fontFamily: FONTS.regular
  },
  modalMeta: {
    color: COLORS.gray,
    fontSize: SIZES.small,
    marginBottom: SIZES.small,
    fontFamily: FONTS.regular
  }
  ,
  headerImage: {
    width: '100%',
    borderRadius: SIZES.borderRadius,
    marginBottom: SIZES.padding,
    backgroundColor: COLORS.cardLight,
  }
});
