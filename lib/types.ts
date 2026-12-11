export type Period = {
  key: string;
  label: string;
  since: string; // YYYY-MM-DD
  until: string; // YYYY-MM-DD
};

export type AdMetrics = {
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  linkClicks: number;
  ctr: number; // %
  cpc: number;
  cpm: number;
  leads: number;
  cpl: number;
  conversations: number;
  profileVisits: number;
  frequency: number;
};

export type AdRow = {
  id: string;
  name: string;
  status: string;
  campaignId: string;
  campaignName: string;
  adsetId: string;
  adsetName: string;
  thumbnail: string | null;
  metrics: AdMetrics;
};

export type AdsetNode = {
  id: string;
  name: string;
  status: string;
  metrics: AdMetrics;
  ads: AdRow[];
};

export type CampaignNode = {
  id: string;
  name: string;
  status: string;
  objective: string;
  metrics: AdMetrics;
  adsets: AdsetNode[];
};

export type MonthPoint = {
  month: string; // YYYY-MM
  spend: number;
  leads: number;
  cpl: number;
  ctr: number;
  clicks: number;
};

export type DayPoint = { date: string; spend: number; leads: number };

export type AdsReport = {
  demo: boolean;
  period: Period;
  totals: AdMetrics;
  monthly: MonthPoint[];
  daily: DayPoint[];
  campaigns: CampaignNode[];
  ads: AdRow[];
  warnings: string[];
};

export type IgProfile = {
  username: string;
  name: string;
  picture: string | null;
  followers: number;
  follows: number;
  mediaCount: number;
};

export type IgTotals = {
  reach: number | null;
  views: number | null;
  profileViews: number | null;
  accountsEngaged: number | null;
  interactions: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  websiteClicks: number | null;
  newFollowers: number | null;
  engagementRate: number | null; // % interações / alcance
};

export type IgPostType = "Reels" | "Carrossel" | "Imagem" | "Vídeo";

export type IgPost = {
  id: string;
  caption: string;
  type: IgPostType;
  thumb: string | null;
  permalink: string;
  timestamp: string;
  likes: number;
  comments: number;
  saves: number | null;
  shares: number | null;
  reach: number | null;
  views: number | null;
  interactions: number;
  engagementRate: number | null;
};

export type IgStory = {
  id: string;
  thumb: string | null;
  permalink: string;
  timestamp: string;
  reach: number | null;
  views: number | null;
  replies: number | null;
  shares: number | null;
  interactions: number | null;
};

export type IgReport = {
  demo: boolean;
  period: Period;
  profile: IgProfile;
  totals: IgTotals;
  reachDaily: { date: string; reach: number }[];
  posts: IgPost[];
  stories: IgStory[];
  warnings: string[];
};
