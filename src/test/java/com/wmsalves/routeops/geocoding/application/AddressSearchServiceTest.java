package com.wmsalves.routeops.geocoding.application;

import com.wmsalves.routeops.geocoding.domain.AddressMatch;
import com.wmsalves.routeops.geocoding.domain.AddressSearchUnavailableException;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AddressSearchServiceTest {

    private static final AddressMatch MATCH = new AddressMatch("Praça Sete", BigDecimal.ONE, BigDecimal.TEN);

    @Test
    void shouldAskTheProviderOnceForEquivalentQueries() {
        List<String> queries = new ArrayList<>();
        AddressSearchService service = new AddressSearchService(query -> {
            queries.add(query);
            return List.of(MATCH);
        });

        assertThat(service.search("  Praça   Sete ")).containsExactly(MATCH);
        assertThat(service.search("praça sete")).containsExactly(MATCH);
        assertThat(queries).containsExactly("Praça Sete");
    }

    @Test
    void shouldNotRememberAFailure() {
        List<String> queries = new ArrayList<>();
        AddressSearchService service = new AddressSearchService(query -> {
            queries.add(query);
            throw new AddressSearchUnavailableException("down");
        });

        assertThatThrownBy(() -> service.search("Savassi")).isInstanceOf(AddressSearchUnavailableException.class);
        assertThatThrownBy(() -> service.search("Savassi")).isInstanceOf(AddressSearchUnavailableException.class);
        assertThat(queries).containsExactly("Savassi", "Savassi");
    }
}
