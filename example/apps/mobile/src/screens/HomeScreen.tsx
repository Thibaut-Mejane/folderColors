import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useOrders } from '../hooks/useOrders';

export function HomeScreen({ navigation }) {
  const { orders, refreshing, refresh } = useOrders();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>My orders</Text>
      <FlatList
        data={orders}
        keyExtractor={(order) => order.id}
        refreshing={refreshing}
        onRefresh={refresh}
        renderItem={({ item }) => (
          <Pressable
            style={styles.row}
            onPress={() => navigation.navigate('Order', { id: item.id })}
          >
            <Text style={styles.name}>Order #{item.number}</Text>
            <Text style={styles.status}>{item.status}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#fafafa' },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 12 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#ddd',
  },
  name: { fontSize: 16 },
  status: { fontSize: 14, color: '#888' },
});
