import { FontAwesome } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Product } from '../../types';

const PRODUCT_CACHE_KEY = 'products';
const FAVORITES_KEY = 'favorites';

async function fetchSingleProduct(id: number): Promise<Product> {
  try {
    const res = await fetch(`https://dummyjson.com/products/${id}`);
    if (!res.ok) throw new Error('Network error');
    const product: Product = await res.json();

    // Merge into cached products list for offline use
    const cachedRaw = await AsyncStorage.getItem(PRODUCT_CACHE_KEY);
    let cached: Product[] = cachedRaw ? JSON.parse(cachedRaw) : [];
    const exists = cached.find(p => p.id === product.id);
    if (!exists) {
      cached.push(product);
      await AsyncStorage.setItem(PRODUCT_CACHE_KEY, JSON.stringify(cached));
    }
    return product;
  } catch {
    // Offline fallback
    const cachedRaw = await AsyncStorage.getItem(PRODUCT_CACHE_KEY);
    if (cachedRaw) {
      const cached: Product[] = JSON.parse(cachedRaw);
      const local = cached.find(p => p.id === id);
      if (local) return local;
    }
    throw new Error('Could not load data. Please check your connection.');
  }
}

async function readFavorites(): Promise<number[]> {
  const raw = await AsyncStorage.getItem(FAVORITES_KEY);
  return raw ? JSON.parse(raw) : [];
}

async function toggleFavorite(id: number, queryClient: any) {
  const current: number[] = await readFavorites();
  let next: number[];
  if (current.includes(id)) {
    next = current.filter(f => f !== id);
  } else {
    next = [...current, id];
  }
  await AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  queryClient.setQueryData(['favorites'], next);
  return next;
}

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams();
  const numericId = Number(id);
  const queryClient = useQueryClient();

  const { data: product, isLoading, error } = useQuery({
    queryKey: ['product', numericId],
    queryFn: () => fetchSingleProduct(numericId),
  });

  const { data: favorites = [] } = useQuery({
    queryKey: ['favorites'],
    queryFn: readFavorites,
  });

  const isFavorite = useMemo(() => favorites.includes(numericId), [favorites, numericId]);

  const onToggleFavorite = async () => {
    try {
      await toggleFavorite(numericId, queryClient);
    } catch {
      Alert.alert('Error', 'Cannot update favorites.');
    }
  };

  // Thêm state/ref cho điều hướng ảnh
  const imagesRef = useRef<FlatList<string>>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);

  // Danh sách ảnh dùng chung cho ảnh lớn + thumbnail
  const images = useMemo(() => {
    if (!product) return [];
    return product.images && product.images.length > 0
      ? product.images
      : product.thumbnail
      ? [product.thumbnail]
      : [];
  }, [product]);

  const goPrev = () => {
    const next = Math.max(0, selectedIdx - 1);
    imagesRef.current?.scrollToIndex({ index: next, animated: true });
    setSelectedIdx(next);
  };
  const goNext = () => {
    const next = Math.min(images.length - 1, selectedIdx + 1);
    imagesRef.current?.scrollToIndex({ index: next, animated: true });
    setSelectedIdx(next);
  };

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (error || !product) {
    return (
      <View style={styles.center}>
        <Text>{(error as Error)?.message || 'Error loading product.'}</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{product.title}</Text>
        <TouchableOpacity onPress={onToggleFavorite} style={styles.favoriteButton}>
          <FontAwesome
            name={isFavorite ? 'star' : 'star-o'}
            size={28}
            color={isFavorite ? '#FFD700' : '#888'}
          />
        </TouchableOpacity>
      </View>
      <Text style={styles.idText}>ID: {product.id}</Text>

      {/* Ảnh lớn: lấy theo selectedIdx */}
      <Image source={{ uri: images[selectedIdx] }} style={styles.mainImage} />

      {/* Thumbnails có nút trái/phải; bấm thumbnail sẽ đổi ảnh lớn */}
      <View style={styles.imagesWrapper}>
        <TouchableOpacity
          onPress={goPrev}
          disabled={selectedIdx <= 0}
          style={[styles.navBtn, styles.leftBtn, selectedIdx <= 0 && styles.navBtnDisabled]}
        >
          <FontAwesome name="chevron-left" size={18} color="#fff" />
        </TouchableOpacity>

        <FlatList
          ref={imagesRef}
          horizontal
          data={images}
          keyExtractor={(uri) => uri}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.imagesRow}
          renderItem={({ item, index }) => (
            <TouchableOpacity
              onPress={() => {
                setSelectedIdx(index);
                imagesRef.current?.scrollToIndex({ index, animated: true });
              }}
            >
              <Image
                source={{ uri: item }}
                style={[styles.thumb, index === selectedIdx && styles.thumbSelected]}
              />
            </TouchableOpacity>
          )}
          onMomentumScrollEnd={(e) => {
            const itemWidth = 88; // 80 (thumb) + 8 (marginRight)
            const x = e.nativeEvent.contentOffset.x;
            const idx = Math.round(x / itemWidth);
            // Chỉ cập nhật nếu index hợp lệ
            if (idx >= 0 && idx < images.length) setSelectedIdx(idx);
          }}
        />

        <TouchableOpacity
          onPress={goNext}
          disabled={selectedIdx >= images.length - 1}
          style={[styles.navBtn, styles.rightBtn, selectedIdx >= images.length - 1 && styles.navBtnDisabled]}
        >
          <FontAwesome name="chevron-right" size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>Description</Text>
      <Text style={styles.text}>{product.description}</Text>

      <View style={styles.infoGrid}>
        <View style={styles.infoItem}>
          <Text style={styles.label}>Images:</Text>
          <Text style={styles.value}>{product.images.length}</Text>
        </View>
        <View style={styles.infoItem}>
          <Text style={styles.label}>Price:</Text>
          <Text style={styles.value}>${product.price}</Text>
        </View>
        <View style={styles.infoItem}>
          <Text style={styles.label}>Discount:</Text>
          <Text style={styles.value}>{product.discountPercentage}%</Text>
        </View>
        <View style={styles.infoItem}>
          <Text style={styles.label}>Rating:</Text>
          <Text style={styles.value}>{product.rating}</Text>
        </View>
        <View style={styles.infoItem}>
          <Text style={styles.label}>Stock:</Text>
          <Text style={styles.value}>{product.stock}</Text>
        </View>
        <View style={styles.infoItem}>
          <Text style={styles.label}>Brand:</Text>
          <Text style={styles.value}>{product.brand}</Text>
        </View>
        <View style={styles.infoItem}>
          <Text style={styles.label}>Category:</Text>
          <Text style={styles.value}>{product.category}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  container: { padding: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { fontSize: 22, fontWeight: '600', flex: 1, paddingRight: 12 },
  favoriteButton: { padding: 4 },
  mainImage: { width: '100%', height: 240, borderRadius: 12, marginBottom: 12, backgroundColor: '#eee' },
  imagesWrapper: { position: 'relative', marginBottom: 16 },
  imagesRow: { paddingHorizontal: 8 },
  thumb: { width: 80, height: 80, borderRadius: 8, marginRight: 8, backgroundColor: '#eee' },
  thumbSelected: { borderWidth: 2, borderColor: '#007BFF' },
  navBtn: {
    position: 'absolute',
    top: 24,
    zIndex: 2,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#00000066',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leftBtn: { left: 8 },
  rightBtn: { right: 8 },
  navBtnDisabled: { opacity: 0.35 },
  sectionTitle: { fontSize: 18, fontWeight: '600', marginBottom: 6 },
  text: { fontSize: 14, lineHeight: 20, color: '#333', marginBottom: 16 },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  infoItem: { width: '50%', marginBottom: 10 },
  label: { fontSize: 13, color: '#666' },
  value: { fontSize: 15, fontWeight: '500' },
  idText: { fontSize: 12, color: '#666', marginBottom: 8 },
});