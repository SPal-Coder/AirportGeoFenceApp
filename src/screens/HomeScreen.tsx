import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StatusBar,
  Platform
} from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { useLocation } from '../context/LocationContext';
import { SafeAreaView } from 'react-native-safe-area-context';

type Props = StackScreenProps<RootStackParamList, 'Home'>;

const ACCURACY_THRESHOLD = 50; // meters

const formatTimestamp = (ts: number): string => {
  const date = new Date(ts);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

const HomeScreen: React.FC<Props> = ({ navigation }) => {
  const { location, history, permissionGranted, error, requestPermission } = useLocation();
  const isAccuracySufficient = location ? location.accuracy <= ACCURACY_THRESHOLD : false;

  const handleNavigate = () => {
    if (location) {
      navigation.navigate('AirportStatus', { location });
    }
  };

  if (permissionGranted === 'pending') {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color="#6366F1" />
        <Text style={styles.statusText}>Checking location permissions...</Text>
      </SafeAreaView>
    );
  }

  if (permissionGranted === 'denied') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" />
        <View style={styles.card}>
          <Text style={styles.errorHeader}>Access Denied</Text>
          <Text style={styles.errorText}>
            {error || 'Location access is required for this app to detect airports and terminals.'}
          </Text>
          <TouchableOpacity style={styles.button} onPress={requestPermission}>
            <Text style={styles.buttonText}>Grant Permission</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        
        {/* Live Radar/Pulsing Visual Area */}
        <View style={styles.radarContainer}>
          <View style={[styles.radarCircle, isAccuracySufficient ? styles.radarGreen : styles.radarOrange]}>
            <Text style={styles.radarSignalIcon}>📡</Text>
          </View>
          <Text style={styles.radarLabel}>
            {location ? 'Continuous Tracking Active' : 'Acquiring GPS Signal...'}
          </Text>
        </View>

        {/* Live Location Reading */}
        {location ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>CURRENT GPS FIX</Text>
            
            <View style={styles.coordinateRow}>
              <View style={styles.coordinateCol}>
                <Text style={styles.label}>LATITUDE</Text>
                <Text style={styles.coordinateText}>{location.latitude.toFixed(6)}°</Text>
              </View>
              <View style={styles.coordinateCol}>
                <Text style={styles.label}>LONGITUDE</Text>
                <Text style={styles.coordinateText}>{location.longitude.toFixed(6)}°</Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.metaRow}>
              <View>
                <Text style={styles.label}>ACCURACY</Text>
                <Text style={[styles.accuracyText, isAccuracySufficient ? styles.textGreen : styles.textOrange]}>
                  {location.accuracy.toFixed(1)} meters
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.label}>LAST FIX</Text>
                <Text style={styles.timeText}>{formatTimestamp(location.timestamp)}</Text>
              </View>
            </View>

            {/* Threshold progress indicator */}
            <View style={styles.progressContainer}>
              <View style={styles.progressBarBg}>
                <View 
                  style={[
                    styles.progressBarFill, 
                    { 
                      width: `${Math.min(100, (ACCURACY_THRESHOLD / location.accuracy) * 100)}%`,
                      backgroundColor: isAccuracySufficient ? '#10B981' : '#F59E0B'
                    }
                  ]} 
                />
              </View>
              <Text style={styles.progressLabel}>
                {isAccuracySufficient 
                  ? 'Accuracy sufficient for geofencing' 
                  : `Waiting for accuracy ≤ ${ACCURACY_THRESHOLD}m (Target)`}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.card}>
            <ActivityIndicator size="small" color="#6366F1" style={{ marginBottom: 12 }} />
            <Text style={styles.cardTextCentered}>Waiting for location fix...</Text>
          </View>
        )}

        {/* Error notification banner if any */}
        {error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorCardText}>{error}</Text>
          </View>
        )}

        {/* Check Airport Status action button */}
        <TouchableOpacity
          style={[styles.actionButton, !isAccuracySufficient && styles.disabledButton]}
          disabled={!isAccuracySufficient}
          onPress={handleNavigate}
        >
          {isAccuracySufficient ? (
            <Text style={styles.actionButtonText}>Check Airport Status ➔</Text>
          ) : (
            <View style={styles.row}>
              <ActivityIndicator size="small" color="#94A3B8" style={{ marginRight: 8 }} />
              <Text style={styles.disabledButtonText}>Optimizing Accuracy...</Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Location History - Bonus feature */}
        <View style={styles.historyContainer}>
          <Text style={styles.historyTitle}>LOCATION HISTORY (LAST 10 FIXES)</Text>
          {history.length > 0 ? (
            history.map((item, index) => (
              <View key={item.timestamp} style={styles.historyItem}>
                <View style={styles.historyLeft}>
                  <Text style={styles.historyIndex}>#{history.length - index}</Text>
                  <View>
                    <Text style={styles.historyCoords}>
                      {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
                    </Text>
                    <Text style={styles.historyTime}>{formatTimestamp(item.timestamp)}</Text>
                  </View>
                </View>
                <Text style={[
                  styles.historyAccuracy,
                  item.accuracy <= ACCURACY_THRESHOLD ? styles.textGreen : styles.textOrange
                ]}>
                  ±{item.accuracy.toFixed(0)}m
                </Text>
              </View>
            ))
          ) : (
            <Text style={styles.noHistoryText}>No location fixes recorded yet.</Text>
          )}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090D16',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  statusText: {
    color: '#94A3B8',
    fontSize: 16,
    marginTop: 16,
    textAlign: 'center',
  },
  radarContainer: {
    alignItems: 'center',
    marginVertical: 24,
  },
  radarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    borderWidth: 2,
  },
  radarGreen: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderColor: '#10B981',
  },
  radarOrange: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderColor: '#F59E0B',
  },
  radarSignalIcon: {
    fontSize: 32,
  },
  radarLabel: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  card: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#1E293B',
    marginBottom: 20,
  },
  errorCard: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#EF4444',
    marginBottom: 20,
  },
  errorCardText: {
    color: '#FCA5A5',
    fontSize: 13,
    textAlign: 'center',
  },
  cardTitle: {
    color: '#6366F1',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 16,
  },
  coordinateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  coordinateCol: {
    flex: 1,
  },
  label: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 6,
  },
  coordinateText: {
    color: '#F8FAFC',
    fontSize: 22,
    fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace',
    fontWeight: 'bold',
  },
  divider: {
    height: 1,
    backgroundColor: '#1E293B',
    marginVertical: 16,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  accuracyText: {
    fontSize: 16,
    fontWeight: '700',
  },
  timeText: {
    color: '#E2E8F0',
    fontSize: 16,
    fontWeight: '600',
  },
  textGreen: {
    color: '#10B981',
  },
  textOrange: {
    color: '#F59E0B',
  },
  progressContainer: {
    marginTop: 18,
  },
  progressBarBg: {
    height: 6,
    backgroundColor: '#1E293B',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  progressLabel: {
    color: '#64748B',
    fontSize: 12,
  },
  actionButton: {
    backgroundColor: '#6366F1',
    borderRadius: 12,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
  disabledButton: {
    backgroundColor: '#1E293B',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  disabledButtonText: {
    color: '#64748B',
    fontSize: 16,
    fontWeight: 'bold',
  },
  button: {
    backgroundColor: '#6366F1',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 24,
    marginTop: 12,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  errorHeader: {
    color: '#EF4444',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  errorText: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 20,
  },
  cardTextCentered: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
  },
  historyContainer: {
    marginTop: 12,
  },
  historyTitle: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 12,
  },
  historyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  historyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  historyIndex: {
    color: '#475569',
    fontSize: 12,
    fontWeight: 'bold',
    width: 28,
  },
  historyCoords: {
    color: '#CBD5E1',
    fontSize: 14,
    fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace',
  },
  historyTime: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  historyAccuracy: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  noHistoryText: {
    color: '#475569',
    fontSize: 13,
    fontStyle: 'italic',
    textAlign: 'center',
    marginVertical: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  }
});

export default HomeScreen;
