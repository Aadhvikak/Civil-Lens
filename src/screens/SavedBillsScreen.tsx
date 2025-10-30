import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Alert, Modal, ScrollView, ActivityIndicator } from 'react-native';
import { getSavedBills, removeBill, subscribeSavedBillsForUser } from '../services/firestoreService';
import { fetchBillDetails } from '../services/congressAPI';
import { summarizeBillDetails } from '../services/gemini';
import { ensureSignedIn } from '../services/firebase';
import { COLORS, SIZES, FONTS } from '../constants/theme';

export default function SavedBillsScreen() {
  const [bills, setBills] = useState<any[]>([]);
  const [uid, setUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSummary, setDetailSummary] = useState<any | null>(null);

  async function handleShowDetails(item: any) {
    try {
      setModalVisible(true);
      setDetailLoading(true);
      setDetailSummary(null);

      const billType = item.billType || item.billType;
      if (!item.congress || !billType || !item.number) {
        setDetailSummary({ title: 'No details', purposeSummary: 'Missing bill identifiers.' });
        setDetailLoading(false);
        return;
      }

      const d = await fetchBillDetails(item.congress, billType, item.number);
      console.log('SavedBills handleShowDetails - raw:', d.raw);

      const summary = await summarizeBillDetails({
        purpose: d.purpose,
        enactmentDate: d.enactmentDate,
        sponsorName: d.sponsorName,
        sponsorParty: d.sponsorParty,
        titles: item.simpleTitle ? [item.simpleTitle] : [],
        latestActionText: item.latestActionText || item.latestActionDate,
        raw: d.raw,
      });

      (summary as any)._raw = d.raw;
      setDetailSummary(summary);
    } catch (err) {
      console.error('Failed to load saved bill details', err);
      setDetailSummary({ title: 'Error', purposeSummary: 'Failed to load bill details.' });
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => {
    let unsub: (() => void) | undefined;

    (async () => {
      setLoading(true);
      const userId = await ensureSignedIn();
      setUid(userId);
      if (!userId) {
        setBills([]);
        setLoading(false);
        return;
      }

      unsub = subscribeSavedBillsForUser(userId, (items) => {
        setBills(items);
        setLoading(false);
      });
    })();

    return () => {
      if (unsub) unsub();
    };
  }, []);

  return (
    <View style={s.container}>
      {loading ? (
        <View style={s.center}>
          <Text>Loading...</Text>
        </View>
      ) : bills.length === 0 ? (
        <View style={s.center}>
          <Text style={s.emptyText}>No saved bills yet.</Text>
        </View>
      ) : (
        <FlatList
          data={bills}
          keyExtractor={(item) => item.id}
          contentContainerStyle={s.list}
          renderItem={({ item }) => (
            <View style={s.card}>
              <TouchableOpacity onPress={() => handleShowDetails(item)}>
                <Text style={s.title}>{item.simpleTitle}</Text>
              </TouchableOpacity>
              <Text style={s.date}>{item.latestActionDate}</Text>
              <Text style={s.summary}>{item.summary}</Text>
              <View style={s.metadata}>
                <Text style={s.tag}>Bill {item.billType} {item.number}</Text>
                <Text style={s.tag}>Congress {item.congress}</Text>
              </View>
              <TouchableOpacity
                style={s.remove}
                onPress={async () => {
                  try {
                    if (!uid) throw new Error('Not signed in');
                    await removeBill(uid, item.id);
                    Alert.alert('Success', 'Bill removed successfully');
                  } catch (error) {
                    console.error('Error removing bill:', error);
                    Alert.alert('Error', 'Failed to remove bill');
                  }
                }}
              >
                <Text style={s.removeText}>Remove</Text>
              </TouchableOpacity>
            </View>
          )}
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
                <TouchableOpacity style={s.remove} onPress={() => setModalVisible(false)}>
                  <Text style={s.removeText}>Close</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : (
              <View>
                <Text style={s.modalTitle}>No details available</Text>
                <TouchableOpacity style={s.remove} onPress={() => setModalVisible(false)}>
                  <Text style={s.removeText}>Close</Text>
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
  list: {
    paddingBottom: SIZES.padding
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
  remove: {
    marginTop: SIZES.small,
    backgroundColor: COLORS.primary,
    padding: SIZES.small,
    borderRadius: SIZES.borderRadius,
    alignItems: 'center'
  },
  removeText: {
    color: COLORS.cardLight,
    fontFamily: FONTS.bold,
    fontSize: SIZES.medium
  },
  center: { 
    flex: 1, 
    justifyContent: 'center', 
    alignItems: 'center' 
  },
  emptyText: {
    fontSize: SIZES.large,
    color: COLORS.gray,
    fontFamily: FONTS.regular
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
});
