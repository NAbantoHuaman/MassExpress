// src/screens/OrdersListScreen.js
import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  FlatList,
  StyleSheet,
} from 'react-native';
import { useMass } from '../context/MassContext';
import { ORDER_STATUS } from '../models/OrderModel';
import { COLORS, GRADIENTS } from '../utils/theme';
import { MassIcon } from '../components/MassIcon';
import { OrderCard } from '../components/OrderCard';
import { GradientView, HeroDecor } from '../components/ui';

const STATUS_FILTERS = [
  { id: 'TODOS', label: 'Todos' },
  { id: ORDER_STATUS.PENDIENTE, label: 'En sala' },
  { id: ORDER_STATUS.EN_ATENCION, label: 'Listos / Ruta' },
  { id: ORDER_STATUS.FINALIZADO, label: 'Entregados' },
  { id: ORDER_STATUS.CANCELADO, label: 'Cancelados' },
];

export const OrdersListScreen = ({ onSelectOrder, onNavigateCreate }) => {
  const { state } = useMass();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('TODOS');

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.orders.filter(order => {
      const matchesStatus =
        statusFilter === 'TODOS' || order.estado === statusFilter;
      const matchesSearch =
        order.id.toLowerCase().includes(q) ||
        order.clienteNombre.toLowerCase().includes(q) ||
        order.descripcion.toLowerCase().includes(q) ||
        order.sedeNombre.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [state.orders, searchQuery, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts = {
      TODOS: state.orders.length,
      [ORDER_STATUS.PENDIENTE]: 0,
      [ORDER_STATUS.EN_ATENCION]: 0,
      [ORDER_STATUS.FINALIZADO]: 0,
      [ORDER_STATUS.CANCELADO]: 0,
    };
    state.orders.forEach(o => {
      if (counts[o.estado] !== undefined) {
        counts[o.estado] += 1;
      }
    });
    return counts;
  }, [state.orders]);

  return (
    <View style={styles.container}>
      {/* Cabecera de Gestión CRUD */}
      <GradientView colors={GRADIENTS.hero} style={styles.header}>
        <HeroDecor />
        <View style={styles.titleRow}>
          <View>
            <Text style={styles.headerTitle}>Mis Pedidos</Text>
            <Text style={styles.headerSubtitle}>
              Historial y estado de tus pedidos
            </Text>
          </View>
          <TouchableOpacity style={styles.newOrderBtn} onPress={onNavigateCreate}>
            <MassIcon name="plus" size={14} color={COLORS.massBlue} strokeWidth={2.8} />
            <Text style={styles.newOrderBtnText}>Pedir más</Text>
          </TouchableOpacity>
        </View>

        {/* Buscador de Solicitudes */}
        <View style={styles.searchBar}>
          <MassIcon name="search" size={16} color={COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Buscar por código, tienda o dirección..."
            placeholderTextColor={COLORS.textMuted}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <MassIcon name="x" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Chips de Filtro por Estado con Contador (con scroll horizontal) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterChipsRow}>
          {STATUS_FILTERS.map(filter => {
            const active = statusFilter === filter.id;
            const count = statusCounts[filter.id] || 0;
            return (
              <TouchableOpacity
                key={filter.id}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setStatusFilter(filter.id)}>
                <Text
                  style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {filter.label} ({count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </GradientView>

      {/* Listado de Tarjetas */}
      <FlatList
        data={filteredOrders}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <OrderCard order={item} onPress={order => onSelectOrder(order.id)} />
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <MassIcon name="package" size={36} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>Sin pedidos por aquí</Text>
            <Text style={styles.emptySub}>
              Tus pedidos realizados aparecerán en esta lista.
            </Text>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    backgroundColor: COLORS.massBlue,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#FFFFFF', letterSpacing: -0.3 },
  headerSubtitle: { fontSize: 13, color: '#CBD5E1', marginTop: 2, fontWeight: '400' },
  newOrderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.massYellow,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    gap: 5,
  },
  newOrderBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.massBlueDark },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14, fontWeight: '500', color: COLORS.textPrimary },
  filterChipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 8,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  filterChipActive: {
    backgroundColor: '#FFFFFF',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  filterChipTextActive: {
    color: COLORS.massBlue,
    fontWeight: '700',
  },
  listContent: {
    padding: 16,
    paddingBottom: 90,
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 32,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 20,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
});
