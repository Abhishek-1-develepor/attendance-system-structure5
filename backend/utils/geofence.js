// geofence.js
const geolib = require("geolib");
const { OFFICE_LOCATION, OFFICE_RADIUS_METERS } = require("../config/environment");

const isInsideOfficeArea = (latitude, longitude, radiusMeters = OFFICE_RADIUS_METERS) => {

  const distance = geolib.getDistance(
    {
      latitude: Number(latitude),
      longitude: Number(longitude)
    },
    OFFICE_LOCATION
  );

  return {
    allowed: distance <= Number(radiusMeters),
    distance
  };
};

module.exports = {
  isInsideOfficeArea,
  OFFICE_LOCATION,
  OFFICE_RADIUS_METERS
};