package com.wmsalves.routeops.geocoding.application;

import com.wmsalves.routeops.geocoding.domain.AddressMatch;

import java.util.List;

public interface AddressProvider {

    /** @throws com.wmsalves.routeops.geocoding.domain.AddressSearchUnavailableException se não puder responder agora */
    List<AddressMatch> search(String query);
}
