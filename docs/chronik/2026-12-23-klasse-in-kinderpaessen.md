**23.12.2026 – Klassenkarten: Die Klasse kommt in den Pass der Kinder.** Wer sich mit der Klassen- bzw. Rettungskarte
(`#/rettung/<Code>`) anmeldete, war Mitglied, aber sein Gerät kannte die Klasse nicht: kein Knopf zur Klassenstadt, keine
Klassenseite, geänderte Namen kamen nicht bei der Klasse an. Beim Öffnen der Klasse trägt das Gerät der Leitung die Klasse
jetzt in die Merkliste jedes Kinderpasses ein, für den es die Klassenausweise hat (`apps/web/src/lib/classPassesList.ts`,
`apps/web/src/console/classes/ConsoleClass.tsx`). Das gilt auch für gedruckte Karten und schon angemeldete Geräte.
