import {
	mdiAccountGroupOutline,
	mdiCogOutline,
	mdiHelpCircleOutline,
	mdiSchoolOutline,
	mdiViewDashboardOutline,
} from "@icons/material";

/** icon keys used in content/help/<locale>/_categories.yml */
const icons: Record<string, string> = {
	rocket: mdiSchoolOutline,
	room: mdiAccountGroupOutline,
	board: mdiViewDashboardOutline,
	admin: mdiCogOutline,
	help: mdiHelpCircleOutline,
};

export const getCategoryIcon = (key: string): string => icons[key] ?? mdiHelpCircleOutline;
