export const scenarios = [
  {
    id: "flood",
    title: "Flood rescue",
    region: "Kerala floodplain",
    latitude: 10.0224,
    longitude: 76.3089,
    description:
      "Floodwater has covered the access roads. Locate the resident sheltering on a rooftop.",
    conditions: "Flooded streets",
    network: "Intermittent",
    color: "#62d2f5",
  },
  {
    id: "quake",
    title: "Earthquake rescue",
    region: "Kathmandu valley",
    latitude: 27.7079,
    longitude: 85.3155,
    description:
      "Collapsed masonry blocks the roads. Establish a relay to reach a resident beside the rubble.",
    conditions: "Roads blocked",
    network: "Disrupted",
    color: "#ffbf72",
  },
  {
    id: "outage",
    title: "Network failure",
    region: "Western Ghats foothills",
    latitude: 12.4256,
    longitude: 75.7382,
    description:
      "The cellular tower is offline. Buffer a distress packet and forward it through the aircraft and ground node.",
    conditions: "Cell tower offline",
    network: "Unavailable",
    color: "#ae9aff",
  },
];

export const relayPosition = [7, 7.25, 11.5];
export const commandPosition = [19, 5.1, -16.6];
export const padPosition = [29.6, 1.18, -15];
export function personPosition(scenario) {
  if (scenario === "flood") return [-3.4, 7.42, 4.2];
  if (scenario === "quake") return [-12.2, 0.42, 5.2];
  return [-0.8, 0.45, 10.7];
}
