import {
	mdiAccountGroupOutline,
	mdiAccountSchoolOutline,
	mdiAlertCircleOutline,
	mdiCogOutline,
	mdiFileDocumentOutline,
	mdiHelpCircleOutline,
	mdiSchoolOutline,
	mdiTextBoxCheckOutline,
	mdiViewDashboardOutline,
} from "@icons/material";

/** icon keys used in content/help/<locale>/_categories.yml */
const icons: Record<string, string> = {
	rocket: mdiSchoolOutline,
	room: mdiAccountGroupOutline,
	board: mdiViewDashboardOutline,
	admin: mdiCogOutline,
	topic: mdiFileDocumentOutline,
	task: mdiTextBoxCheckOutline,
	class: mdiAccountSchoolOutline,
	problem: mdiAlertCircleOutline,
	help: mdiHelpCircleOutline,
};

export const getCategoryIcon = (key: string): string => icons[key] ?? mdiHelpCircleOutline;
