export interface Badge {
  mark: string;
  label: string;
  earned: boolean;
  /** CSS colours for earned badges. */
  bg?: string;
  fg?: string;
}

export interface BadgeGroup {
  title: string;
  total: number;
  items: Badge[];
}
