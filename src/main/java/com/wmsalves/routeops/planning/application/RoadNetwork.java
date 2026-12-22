package com.wmsalves.routeops.planning.application;

import com.wmsalves.routeops.planning.domain.model.GeoPoint;
import com.wmsalves.routeops.planning.domain.model.TravelTable;

import java.util.List;

/**
 * Conhece os caminhos entre os pontos. Nunca falha: sem um mapa de ruas disponível, responde com a linha reta e
 * marca a resposta como aproximada, porque planejar com uma estimativa é melhor do que não planejar.
 */
public interface RoadNetwork {

    /**
     * @param points  pontos entre os quais a tabela precisa responder
     * @param nearby  pontos que devem ser consultados em breve, aproveitados se for preciso buscar dados novos
     */
    Travel travelBetween(List<GeoPoint> points, List<GeoPoint> nearby);

    RoadPath pathThrough(List<GeoPoint> points);

    record Travel(TravelTable table, boolean approximate) {
    }

    /** Pontos do traçado, na ordem de quem percorre a rota. */
    record RoadPath(List<GeoPoint> points, boolean approximate) {
    }
}
