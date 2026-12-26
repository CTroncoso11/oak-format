# Topic

A queue of events, as in Kafka: in which partition each event is, and how far each group has read.

```oak
topic orders "Orders" format 3
partitions 3 [key: customer]
event Ana "created" [partition: 0, offset: 0]
event Beto "created" [partition: 1, offset: 0]
event Ana "paid" [partition: 0, offset: 1]
event Caro "created" [partition: 2, offset: 0]
group mail "Mail" [committed: [2, 1, 1]]
group reports "Reports" [committed: [1, 0, 1]]
```

![Three partitions with their events, and two groups; the reports are two events behind](../../images/en/type-topic.svg)

| Line | What it is |
|---|---|
| `topic id "Title" format 3` | the first line |
| `partitions 3 [key: customer]` | how many there are, and what the key means |
| `event Ana "created" [partition: 0, offset: 1]` | an event: its key, its text and its place |
| `group mail "Mail" [committed: [2, 1, 1]]` | who reads, and the next event that it will read in each partition |

- Without `partition`, the key decides, with the same count that Kafka uses. So the events of one customer stay together and in order.
- The order is kept only inside each partition. To read does not delete.
- A group also takes `pace` (the time for each event), `stop` and `back` (when it stops and comes back): `[pace: 1500ms, stop: 2300ms, back: 7300ms]`.
