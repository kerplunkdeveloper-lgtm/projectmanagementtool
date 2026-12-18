import InfluencerDataView from "./InfluencerDataView";

// Modal Artist tab: its own component so it can grow its own columns / filters later
const CONFIG = {
  columns: ["onboardingDate", "influencerName", "portfolioLink", "links", "contactNumber", "charges", "location", "smInContact", "clientUsed", "remarks"],
  labels: { influencerName: "Artist Name", charges: "Charges (₹)" },
  amountCharges: true, // charges are a manual INR amount instead of the dropdown
  importColumns: "Artist Name, Portfolio Link, Social Links, Contact Number, Charges, Location, SM in contact, Client used, Remarks",
  importPreview: [["Artist", "influencerName"], ["Portfolio", "portfolioLink"], ["Social", "links"], ["Contact", "contactNumber"], ["Charges", "charges"], ["Location", "location"], ["SM", "smInContact"], ["Client", "clientUsed"]],
  type: "model",
  noun: "Model Artist",
  plural: "model artists",
  statLabel: "Model artists",
  importTitle: "Model Artists",
  exportName: "model-artist-data",
  title: "Modal Artist Data",
  subtitle: "Modal artists, contacts and collaborations in one place",
};

const ModalArtistTab = ({ tabs, onChanged }) => <InfluencerDataView key="model" config={CONFIG} tabs={tabs} onChanged={onChanged} />;

export default ModalArtistTab;
