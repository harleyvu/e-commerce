import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Product } from '../../types';

const PRODUCT_CACHE_KEY = 'products';
const FAVORITES_KEY = 'favorites';

async function readFavorites(): Promise<number[]> {
  const raw = await AsyncStorage.getItem(FAVORITES_KEY);
  return raw ? JSON.parse(raw) : [];
}

async function readCachedProducts(): Promise<Product[]> {
  const raw = await AsyncStorage.getItem(PRODUCT_CACHE_KEY);
  return raw ? JSON.parse(raw) : [];
}

export default function FavoritesScreen() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  // Load favorites ids only from local DB
  const {
    data: favoriteIds = [],
    isLoading: favLoading,
    refetch: refetchFavorites,
    error: favError,
  } = useQuery({
    queryKey: ['favorites'],
    queryFn: readFavorites,
  });

  // Load cached products only from local DB (no network)
  const {
    data: cachedProducts = [],
    isLoading: productsLoading,
    refetch: refetchCachedProducts,
    error: productsError,
  } = useQuery({
    queryKey: ['cachedProducts'],
    queryFn: readCachedProducts,
  });

  // Refetch cached products whenever screen focuses or favorites change (to reflect merges done in Detail)
  useFocusEffect(
    useCallback(() => {
      refetchCachedProducts();
      refetchFavorites();
    }, [refetchCachedProducts, refetchFavorites])
  );

  useEffect(() => {
    // When favorites change (from Detail), refresh local products snapshot
    refetchCachedProducts();
  }, [favoriteIds, refetchCachedProducts]);

  const favoriteItems: Product[] = useMemo(() => {
    if (!favoriteIds?.length) return [];
    const map = new Map<number, Product>();
    for (const p of cachedProducts) map.set(p.id, p);
    return favoriteIds
      .map(id => map.get(id))
      .filter((p): p is Product => !!p);
  }, [favoriteIds, cachedProducts]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    favoriteItems.forEach(p => set.add(p.category));
    return Array.from(set);
  }, [favoriteItems]);

  const filteredFavorites = useMemo(() => {
    let items = favoriteItems;
    if (selectedCategory) {
      items = items.filter(p => p.category === selectedCategory);
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      items = items.filter(p => p.title.toLowerCase().includes(q));
    }
    return items;
  }, [favoriteItems, searchQuery, selectedCategory]);

  if (favLoading || productsLoading) {
    return <View style={styles.center}><ActivityIndicator size="large" /></View>;
  }

  if ((favError || productsError) && favoriteIds.length === 0) {
    return <View style={styles.center}><Text>Could not load data. Please check your connection.</Text></View>;
  }

  if (!favoriteIds.length) {
    return (
      <View style={styles.container}>
        <TextInput
          style={styles.searchBar}
          placeholder="Search favorites..."
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyText}>You have no favorites yet</Text>
        </View>
      </View>
    );
  }

  const renderProduct = ({ item }: { item: Product }) => {
    const discount = item.discountPercentage ?? 0;
    const hasDiscount = discount > 0;
    const finalPrice = hasDiscount ? item.price * (1 - discount / 100) : item.price;

    return (
      <Link href={`/details/${item.id}`} asChild>
        <TouchableOpacity style={styles.card}>
          <View style={styles.imageWrap}>
            <Image source={{ uri: item.thumbnail }} style={styles.cardImage} />
            {hasDiscount && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>-{Math.round(discount)}%</Text>
              </View>
            )}
          </View>

          <View style={styles.cardBody}>
            <Text style={styles.brand} numberOfLines={1}>{item.brand}</Text>
            <Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text>

            <View style={styles.ratingRow}>
              <Text style={styles.rating}>★ {item.rating?.toFixed(1)}</Text>
            </View>

            <View style={styles.priceRow}>
              {hasDiscount && (
                <Text style={styles.oldPrice}>${item.price.toFixed(2)}</Text>
              )}
              <Text style={styles.price}>
                ${finalPrice.toFixed(2)}
              </Text>
            </View>
          </View>
        </TouchableOpacity>
      </Link>
    );
  };

  const Header = () => (
    <View style={styles.header}>
      <TextInput
        style={styles.searchBar}
        placeholder="Search favorites..."
        value={searchQuery}
        onChangeText={setSearchQuery}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsContent}
      >
        {['All', ...categories].map((item) => {
          const selected =
            (item === 'All' && !selectedCategory) || selectedCategory === item;
          return (
            <TouchableOpacity
              key={item}
              onPress={() => setSelectedCategory(item === 'All' ? null : item)}
              style={[styles.chip, selected && styles.chipSelected]}
              activeOpacity={0.7}
            >
              <Text
                numberOfLines={1}
                style={[styles.chipText, selected && styles.chipTextSelected]}
              >
                {item}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <FlatList
      data={filteredFavorites}
      renderItem={renderProduct}
      keyExtractor={(item) => item.id.toString()}
      numColumns={2}
      columnWrapperStyle={styles.columnWrap}
      contentContainerStyle={styles.gridContent}
      ListHeaderComponent={Header}
      ListEmptyComponent={
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyText}>You have no favorites yet</Text>
        </View>
      }
      showsVerticalScrollIndicator={false}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, backgroundColor: '#fff' },

  // header (giữ nguyên)
  header: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 6, backgroundColor: '#fff' },
  searchBar: {
    height: 40, borderColor: '#D0D5DD', borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, marginBottom: 6,
  },
  chipsContent: { paddingRight: 4 },
  chip: {
    height: 30, paddingHorizontal: 14, borderRadius: 15, backgroundColor: '#F2F4F7',
    borderWidth: 1, borderColor: '#E5E7EB', justifyContent: 'center', marginRight: 8,
  },
  chipSelected: { backgroundColor: '#0A84FF', borderColor: '#0A84FF' },
  chipText: { fontSize: 13, color: '#111827' },
  chipTextSelected: { color: '#fff', fontWeight: '600' },

  // grid
  gridContent: { paddingHorizontal: 8, paddingBottom: 16 },
  columnWrap: { gap: 8 },

  // card (dùng chung như List)
  card: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    overflow: 'hidden',
    marginVertical: 6,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  imageWrap: { position: 'relative', backgroundColor: '#f2f2f2' },
  cardImage: { width: '100%', aspectRatio: 3 / 4, resizeMode: 'cover' },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#FF3B30',
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  cardBody: { padding: 10, gap: 4 },
  brand: { fontSize: 12, color: '#6B7280' },
  cardTitle: { fontSize: 14, color: '#111827', fontWeight: '600', minHeight: 36 },
  ratingRow: { flexDirection: 'row', alignItems: 'center' },
  rating: { fontSize: 12, color: '#F59E0B' },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 4 },
  oldPrice: { fontSize: 12, color: '#9CA3AF', textDecorationLine: 'line-through' },
  price: { fontSize: 16, color: '#111827', fontWeight: '700' },

  // empty
  emptyWrap: { alignItems: 'center', paddingVertical: 24 },
  emptyText: { color: '#666' },
});