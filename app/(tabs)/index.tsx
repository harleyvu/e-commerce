import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Product } from '../../types';

const fetchProducts = async (): Promise<{ products: Product[], categories: string[] }> => {
  try {
    const response = await fetch('https://dummyjson.com/products?limit=100');
    if (!response.ok) {
      throw new Error('Network response was not ok');
    }
    const data = await response.json();
    await AsyncStorage.setItem('products', JSON.stringify(data.products));
    const categories = [...new Set(data.products.map((p: Product) => p.category))] as string[];
    await AsyncStorage.setItem('categories', JSON.stringify(categories));
    return { products: data.products, categories };
  } catch (error) {
    console.error('Fetch error:', error);
    const cachedProducts = await AsyncStorage.getItem('products');
    const cachedCategories = await AsyncStorage.getItem('categories');
    if (cachedProducts) {
      return {
        products: JSON.parse(cachedProducts),
        categories: cachedCategories ? JSON.parse(cachedCategories) : []
      };
    }
    throw new Error('Could not load data. Please check your connection.');
  }
};

export default function ProductListScreen() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['products'],
    queryFn: fetchProducts,
  });

  const filteredProducts = useMemo(() => {
    let products = data?.products || [];
    if (selectedCategory) {
      products = products.filter(p => p.category === selectedCategory);
    }
    if (searchQuery) {
      products = products.filter(p =>
        p.title.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }
    return products;
  }, [data?.products, searchQuery, selectedCategory]);

  if (isLoading) {
    return <View style={styles.center}><ActivityIndicator size="large" /></View>;
  }

  if (error) {
    return <View style={styles.center}><Text>{error.message}</Text></View>;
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

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.searchBar}
        placeholder="Search products..."
        value={searchQuery}
        onChangeText={setSearchQuery}
      />
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScrollView}>
           <TouchableOpacity onPress={() => setSelectedCategory(null)} style={[styles.categoryChip, !selectedCategory ? styles.categoryChipSelected : {}]}>
                <Text style={styles.categoryText}>All</Text>
            </TouchableOpacity>
          {data?.categories.map(category => (
            <TouchableOpacity key={category} onPress={() => setSelectedCategory(category)} style={[styles.categoryChip, selectedCategory === category ? styles.categoryChipSelected : {}]}>
              <Text style={styles.categoryText}>{category}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
      <FlatList
        data={filteredProducts}
        renderItem={renderProduct}
        keyExtractor={item => item.id.toString()}
        numColumns={2}
        contentContainerStyle={styles.gridContent}
        columnWrapperStyle={styles.columnWrap}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, backgroundColor: '#fff' },

  // grid
  gridContent: { paddingHorizontal: 8, paddingBottom: 16 },
  columnWrap: { gap: 8 },

  // card
  card: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    overflow: 'hidden',
    marginVertical: 6,
    // shadow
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

  // remove old row list styles
  // itemContainer, list, thumbnail, title (không còn dùng cho grid)
  searchBar: {
    height: 40, borderColor: 'gray', borderWidth: 1, borderRadius: 5, margin: 10, paddingLeft: 10,
  },
  categoryScrollView: { paddingHorizontal: 10, paddingBottom: 10 },
  categoryChip: { paddingVertical: 8, paddingHorizontal: 16, backgroundColor: '#f0f0f0', borderRadius: 20, marginRight: 10 },
  categoryChipSelected: { backgroundColor: '#007BFF' },
  categoryText: { color: '#333' },
});