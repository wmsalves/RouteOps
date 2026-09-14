package com.wmsalves.routeops.deliveries.infrastructure.web;

import com.jayway.jsonpath.JsonPath;

final class JsonTestHelper {

    private JsonTestHelper() {
    }

    static String stringValue(String json, String property) {
        return JsonPath.read(json, "$." + property);
    }
}
