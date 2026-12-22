package com.wmsalves.routeops.deliveries.domain.model;

import com.wmsalves.routeops.deliveries.domain.exception.InvalidDeliveryDetailsException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProofOfDeliveryTest {

    private static final Instant NOW = Instant.parse("2026-01-10T11:00:00Z");

    @Test
    void shouldTrimTheNameAndTreatABlankSignatureAsAbsent() {
        ProofOfDelivery proof = new ProofOfDelivery("  Helena Souza ", " ", NOW);

        assertThat(proof.receivedBy()).isEqualTo("Helena Souza");
        assertThat(proof.signature()).isNull();
    }

    @Test
    void shouldRequireAName() {
        assertThatThrownBy(() -> new ProofOfDelivery("  ", null, NOW)).isInstanceOf(InvalidDeliveryDetailsException.class);
        assertThatThrownBy(() -> new ProofOfDelivery(null, null, NOW)).isInstanceOf(InvalidDeliveryDetailsException.class);
    }

    @Test
    void shouldAcceptALongSignatureUpToTheLimit() {
        String longest = "M100 100" + "L200 100".repeat(999);
        assertThat(new ProofOfDelivery("Helena", longest, NOW).signature()).hasSize(8000);
        assertThatThrownBy(() -> new ProofOfDelivery("Helena", longest + "L1 1", NOW))
                .isInstanceOf(InvalidDeliveryDetailsException.class);
    }

    @ParameterizedTest
    @ValueSource(strings = {"L10 10", "M10", "M10 10Z", "M10 10L-5 3", "M10 10L1000 3", "url(#x)", "M10 10\"><script>"})
    void shouldRejectAnythingThatIsNotADrawing(String signature) {
        assertThatThrownBy(() -> new ProofOfDelivery("Helena", signature, NOW))
                .isInstanceOf(InvalidDeliveryDetailsException.class);
    }
}
