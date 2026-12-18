import InfluencerDataView from "./InfluencerDataView";

// Influencer tab: its own component so it can grow its own columns / filters later
const CONFIG = {
  columns: ["onboardingDate", "influencerName", "followers", "accountName", "contactNumber", "category", "charges", "smInContact", "clientUsed", "location", "updatedAt", "remarks"],
  importColumns: "Influencer Name, Account name, Contact Number, Social Links, Followers, Charges, SM in contact, Client used, Remarks, Location",
  importPreview: [["Influencer", "influencerName"], ["Account", "accountName"], ["Category", "category"], ["Followers", "followers"], ["Charges", "charges"], ["SM", "smInContact"], ["Client", "clientUsed"], ["Location", "location"]],
  type: "influencer",
  noun: "Influencer",
  plural: "influencers",
  statLabel: "Influencers",
  importTitle: "Influencers",
  exportName: "influencer-data",
  title: "Influencer Data",
  subtitle: "Creators, contacts and collaborations in one place",
};

const InfluencerTab = ({ tabs, onChanged }) => <InfluencerDataView key="influencer" config={CONFIG} tabs={tabs} onChanged={onChanged} />;

export default InfluencerTab;
