package com.wmsalves.routeops.shared.infrastructure.http;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/** Guarda em memória os resultados usados mais recentemente, para não repetir chamadas a serviços externos. */
public class RecentCache<K, V> {

    private static final float LOAD_FACTOR = 0.75f;

    private final Map<K, V> entries;

    public RecentCache(int maximumSize) {
        this.entries = new LinkedHashMap<>(16, LOAD_FACTOR, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
                return size() > maximumSize;
            }
        };
    }

    public synchronized Optional<V> get(K key) {
        return Optional.ofNullable(entries.get(key));
    }

    public synchronized void put(K key, V value) {
        entries.put(key, value);
    }
}
