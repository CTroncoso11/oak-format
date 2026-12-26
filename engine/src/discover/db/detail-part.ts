/** Each thing that is read of a database apart from its tables. */
export type DetailPart = 'columns' | 'indexes' | 'foreignKeys' | 'checks' | 'triggers' | 'views' | 'routines';
