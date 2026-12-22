package com.wmsalves.routeops.geocoding.application;

import com.wmsalves.routeops.geocoding.domain.AddressMatch;
import com.wmsalves.routeops.shared.infrastructure.http.RecentCache;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Locale;

@Service
public class AddressSearchService {

    private static final int CACHED_SEARCHES = 500;

    private final AddressProvider provider;
    private final RecentCache<String, List<AddressMatch>> cache = new RecentCache<>(CACHED_SEARCHES);

    public AddressSearchService(AddressProvider provider) {
        this.provider = provider;
    }

    public List<AddressMatch> search(String query) {
        String normalized = query.strip().replaceAll("\\s+", " ");
        String key = normalized.toLowerCase(Locale.ROOT);
        return cache.get(key).orElseGet(() -> {
            List<AddressMatch> matches = provider.search(normalized);
            cache.put(key, matches);
            return matches;
        });
    }
}
