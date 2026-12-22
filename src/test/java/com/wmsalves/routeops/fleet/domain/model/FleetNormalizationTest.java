package com.wmsalves.routeops.fleet.domain.model;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class FleetNormalizationTest {

    @Test
    void shouldTreatPlateFormatsAsTheSamePlate() {
        assertThat(Vehicle.create(" abc-1d23 ", "Fiorino", 650, Clock.systemUTC()).getPlate()).isEqualTo("ABC1D23");
    }

    @Test
    void shouldNormalizeLicenseNumber() {
        Driver driver = Driver.create(UUID.randomUUID(), " Ana Souza ", " ab123 ", Clock.systemUTC());

        assertThat(driver.getLicenseNumber()).isEqualTo("AB123");
        assertThat(driver.getName()).isEqualTo("Ana Souza");
    }
}
